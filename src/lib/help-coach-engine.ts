import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { getProjectBundle, getSettings } from "@/lib/db";
import {
  resolveProviderReadiness,
  runExternalCinemaGeneration,
  type RunCinemaGenerationResult,
} from "@/lib/external-api-runner";
import type { ActiveLoraPayloadItem } from "@/lib/external-models";
import type { ActiveLoraEntry } from "@/lib/lora-registry";
import {
  listDownloads,
  listInstalledModels,
  loadActiveProjectLoras,
  saveActiveProjectLoras,
  searchCivitaiModels,
  startBackgroundModelDownload,
} from "@/lib/lora-store";
import { DATA_ROOT } from "@/lib/paths";
import {
  executeStudioTool,
  probeOllamaStatus as probeOllamaTools,
  rankRemoteLorasByKeywords,
  STUDIO_TOOLS_OPENAI,
} from "@/lib/studio-tools";

const execFileAsync = promisify(execFile);

export function findCoachCodexBin(): string | null {
  const isWin = process.platform === "win32";
  const localCodex = path.join(os.homedir(), ".local", "bin", isWin ? "codex.exe" : "codex");
  const cands = isWin
    ? ["codex.cmd", "codex.exe", localCodex]
    : ["/opt/homebrew/bin/codex", "/usr/local/bin/codex", localCodex];
  for (const c of cands) {
    if (path.isAbsolute(c) && fs.existsSync(c)) return c;
  }
  try {
    const out = execFileSync(isWin ? "where" : "which", ["codex"], {
      env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${path.join(os.homedir(), ".local", "bin")}:${process.env.PATH || ""}` },
      timeout: 2500,
      encoding: "utf-8",
    })
      .split(/\r?\n/)[0]
      ?.trim();
    if (out && fs.existsSync(out)) return out;
  } catch {
    // ignore
  }
  return null;
}

export type CoachAssetMode = "smart" | "current_only" | "download_fresh";
export type CoachOutputPreference =
  | "auto"
  | "video_clip"
  | "image_plate"
  | "music_video"
  | "voice_narration";

export interface CoachLoraPlanItem {
  id: string;
  name: string;
  fileName: string;
  baseModel: string;
  sizeMb: number;
  ratingLabel: "PG" | "PG-13" | "R" | "X" | "XXX";
  nsfw: boolean;
  triggerWords: string[];
  downloadUrl: string;
  pageUrl: string;
  source: string;
  status: "installed" | "to_download";
  selected: boolean;
  localPath?: string;
  weight: number;
}

export interface CoachStepState {
  id: string;
  title: string;
  detail: string;
  status: "pending" | "running" | "done" | "skipped" | "failed";
  progressPct?: number;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
}

export interface CoachPlan {
  id: string;
  projectId: string;
  userGoal: string;
  summary: string;
  goalType: "video_clip" | "image_plate" | "music_video" | "voice_narration";
  assetMode: CoachAssetMode;
  isNsfw: boolean;
  requiresAgeVerification?: boolean;
  aspectRatio: "16:9" | "9:16" | "2.39:1";
  durationSec: number;
  width: number;
  height: number;
  includeKeyframe: boolean;
  includeVideo: boolean;
  includeVoiceover: boolean;
  voiceoverScript: string;
  recommendedImageModelId: string;
  recommendedVideoModelId: string;
  recommendedVoiceModelId: string;
  cameraRig: {
    cameraBodyId: string;
    lensId: string;
    focalMm: string;
    apertureId: string;
    colorGradeId: string;
    cameraMoveId: string;
  };
  positivePrompt: string;
  negativePrompt: string;
  loraRecommendations: CoachLoraPlanItem[];
  matchedCastNames: string[];
  matchedReferenceImagePath?: string;
  estimatedCostLabel: string;
  companionStatus: {
    online: boolean;
    busy: boolean;
    activeJob?: string | null;
    ramTier?: string;
  };
  steps: CoachStepState[];
  createdAt: string;
}

export interface CoachToolCallLog {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  summary: string;
  durationMs: number;
}

export interface CoachRun {
  id: string;
  projectId: string;
  plan: CoachPlan;
  mode?: "planned" | "agent_tools";
  agentBackend?: string;
  agentModel?: string;
  agentReply?: string;
  toolCalls?: CoachToolCallLog[];
  status: "running" | "completed" | "failed";
  steps: CoachStepState[];
  logs: string[];
  outputs: {
    imageRelPath?: string;
    videoRelPath?: string;
    audioRelPath?: string;
    finalMuxedVideoRelPath?: string;
    downloadedLoras: string[];
  };
  error?: string;
  startedAt: string;
  finishedAt?: string;
}

export class SafetyBlockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafetyBlockError";
  }
}

export const HARD_SAFETY_BLOCK_RE =
  /\b(minor|minors|child|children|underage|loli|lolicon|shota|shotacon|preteen|toddler|kid|kids|schoolgirl|schoolboy|teen|teenager|young\s+(?:girl|boy)|rape|non-?consensual|sexual\s+assault|incest|bestiality|zoophilia)\b/i;

const NSFW_INTENT_RE = /\b(nsfw|nude|nudity|erotic|boudoir|uncensored|18\+|adult\s+scene|explicit)\b/i;

declare global {
  // eslint-disable-next-line no-var
  var __movietimeCoachRuns: Map<string, CoachRun> | undefined;
}

function getCoachRunsMap(): Map<string, CoachRun> {
  if (!globalThis.__movietimeCoachRuns) {
    globalThis.__movietimeCoachRuns = new Map();
  }
  return globalThis.__movietimeCoachRuns;
}

function coachRunsFile(projectId: string): string {
  const safeId = projectId.replace(/[^A-Za-z0-9_-]/g, "") || "default";
  return path.join(DATA_ROOT, "projects", safeId, "help_coach_runs.json");
}

function loadPersistedRuns(projectId: string): CoachRun[] {
  const p = coachRunsFile(projectId);
  if (!fs.existsSync(p)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(p, "utf-8"));
    return Array.isArray(parsed) ? (parsed as CoachRun[]) : [];
  } catch {
    return [];
  }
}

function saveCoachRun(run: CoachRun): void {
  getCoachRunsMap().set(run.id, run);
  const p = coachRunsFile(run.projectId);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const existing = loadPersistedRuns(run.projectId).filter((r) => r.id !== run.id);
  const merged = [run, ...existing].slice(0, 20);
  fs.writeFileSync(p, JSON.stringify(merged, null, 2), "utf-8");
}

export function listCoachRuns(projectId: string): CoachRun[] {
  const persisted = loadPersistedRuns(projectId);
  const map = getCoachRunsMap();
  const byId = new Map<string, CoachRun>();
  for (const r of persisted) {
    byId.set(r.id, r);
  }
  for (const r of map.values()) {
    if (r.projectId === projectId) {
      byId.set(r.id, r);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    .slice(0, 20);
}

export function getCoachRun(projectId: string, runId: string): CoachRun | null {
  const inMem = getCoachRunsMap().get(runId);
  if (inMem && inMem.projectId === projectId) return inMem;
  return loadPersistedRuns(projectId).find((r) => r.id === runId) || null;
}

export function deleteCoachRun(projectId: string, runId: string): CoachRun[] {
  getCoachRunsMap().delete(runId);
  const p = coachRunsFile(projectId);
  const next = loadPersistedRuns(projectId).filter((r) => r.id !== runId);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(next, null, 2), "utf-8");
  return next;
}

function appendCinemaHistory(projectId: string, item: RunCinemaGenerationResult): void {
  const p = path.join(DATA_ROOT, "projects", projectId, "cinema_studio", "history.json");
  let cur: RunCinemaGenerationResult[] = [];
  if (fs.existsSync(p)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(p, "utf-8"));
      if (Array.isArray(parsed)) cur = parsed;
    } catch {
      cur = [];
    }
  }
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const next = [item, ...cur.filter((x) => x.id !== item.id)].slice(0, 60);
  fs.writeFileSync(p, JSON.stringify(next, null, 2), "utf-8");
}

export async function probeCompanionHealth(): Promise<{
  online: boolean;
  busy: boolean;
  mlxReady: boolean;
  activeJob?: string | null;
  ramTier?: string;
}> {
  try {
    const res = await fetch("http://127.0.0.1:8789/health", {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return { online: false, busy: false, mlxReady: false };
    const d = (await res.json()) as {
      ok?: boolean;
      busy?: boolean;
      mlxReady?: boolean;
      activeJob?: string | null;
      ramGovernor?: { tier?: string };
    };
    return {
      online: Boolean(d.ok),
      busy: Boolean(d.busy),
      mlxReady: Boolean(d.mlxReady),
      activeJob: d.activeJob || null,
      ramTier: d.ramGovernor?.tier || undefined,
    };
  } catch {
    return { online: false, busy: false, mlxReady: false };
  }
}

export async function probeOllamaStatus(): Promise<{
  available: boolean;
  preferredModel: string;
}> {
  try {
    const res = await fetch("http://127.0.0.1:11434/api/tags", {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return { available: false, preferredModel: "" };
    const data = (await res.json()) as { models?: Array<{ name?: string; model?: string }> };
    const names = (data.models || []).map((m) => String(m.name || m.model || "").trim()).filter(Boolean);
    const preferred =
      names.find((n) => /deepseek/i.test(n)) ||
      names.find((n) => /dolphin|uncensored/i.test(n)) ||
      names[0] ||
      "";
    return { available: Boolean(names.length), preferredModel: preferred };
  } catch {
    return { available: false, preferredModel: "" };
  }
}

function deriveLoraSearchQuery(goal: string, isNsfw: boolean): string {
  const low = goal.toLowerCase();
  const terms: string[] = [];
  if (/viking|nordic|ravnir|berserker|shield|rune/i.test(low)) terms.push("viking nordic");
  else if (/fantasy|dragon|sword|knight|medieval|tolkien|silmarillion/i.test(low)) terms.push("dark fantasy");
  else if (/cyberpunk|neon|sci-fi|futuristic/i.test(low)) terms.push("cyberpunk neon");
  else if (/anime|manga|cel/i.test(low)) terms.push("anime style");
  else if (/boudoir|lingerie|sensual|nude/i.test(low)) terms.push("boudoir photography");
  else if (/portrait|face|skin|photoreal/i.test(low)) terms.push("realism skin detail");
  else terms.push("cinematic lighting");
  if (isNsfw && !terms.join(" ").includes("nsfw")) terms.push("realistic");
  return terms.join(" ").trim();
}

async function refinePromptWithAi(opts: {
  goal: string;
  isNsfw: boolean;
  loraNames: string[];
  triggers: string[];
  deepseekKey?: string;
  deepseekBase?: string;
  deepseekModel?: string;
}): Promise<{ positivePrompt: string; negativePrompt: string; voiceoverScript?: string } | null> {
  const sys = `You are MovieTime Studio's AI Producer & Prompt Engineer.
${opts.isNsfw ? "MODE: 18+ ADULT UNCENSORED ARTISTIC CINEMA (consenting adults 21+ only; never depict minors)." : "MODE: CINEMA SFW (PG/PG-13)."}
LoRA Triggers to weave naturally: ${opts.triggers.join(", ") || "none"}.
Return STRICT JSON ONLY:
{
  "positivePrompt": "vivid cinematic prompt under 90 words",
  "negativePrompt": "concise exclusions",
  "voiceoverScript": "1 short dramatic narration sentence (12-18 words)"
}`;

  const user = `Craft render-ready prompts for this creative goal: ${opts.goal}`;

  try {
    if (opts.deepseekKey) {
      const base = (opts.deepseekBase || "https://api.deepseek.com").replace(/\/+$/, "");
      const model = opts.deepseekModel || "deepseek-chat";
      const res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${opts.deepseekKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: sys },
            { role: "user", content: user },
          ],
          stream: false,
          ...(/reasoner|r1/i.test(model) ? {} : { temperature: 0.65, max_tokens: 450 }),
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (res.ok) {
        const d = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const txt = String(d?.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/gi, "");
        const m = txt.match(/\{[\s\S]*\}/);
        if (m) return JSON.parse(m[0]);
      }
    }

    const ollama = await probeOllamaStatus();
    if (ollama.available && ollama.preferredModel) {
      const res = await fetch("http://127.0.0.1:11434/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: ollama.preferredModel,
          stream: false,
          format: "json",
          keep_alive: "5m",
          options: { num_ctx: 2048, num_predict: 380, temperature: 0.65 },
          messages: [
            { role: "system", content: sys },
            { role: "user", content: user },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (res.ok) {
        const d = (await res.json()) as { message?: { content?: string } };
        const txt = String(d?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/gi, "");
        const m = txt.match(/\{[\s\S]*\}/);
        if (m) return JSON.parse(m[0]);
      }
    }
  } catch {
    // Graceful deterministic fallback below
  }
  return null;
}

/**
 * Audit platform readiness, installed & Civitai LoRAs, project cast, DeepSeek/Ollama,
 * and Companion GPU telemetry to build an actionable Help Coach execution plan.
 */
export async function buildCoachPlan(opts: {
  projectId: string;
  userGoal: string;
  assetMode?: CoachAssetMode;
  outputPreference?: CoachOutputPreference;
  durationSec?: number;
  ageVerified18Plus?: boolean;
  nsfwRequested?: boolean;
}): Promise<CoachPlan> {
  const userGoal = (opts.userGoal || "").trim();
  if (!userGoal) {
    throw new SafetyBlockError("Tell the Help Coach what you want to create first.");
  }
  if (HARD_SAFETY_BLOCK_RE.test(userGoal)) {
    throw new SafetyBlockError(
      "Blocked by mandatory safety policy: minor/underage and non-consensual content are strictly prohibited."
    );
  }

  const assetMode: CoachAssetMode = opts.assetMode || "smart";
  const outputPref: CoachOutputPreference = opts.outputPreference || "auto";
  const ageVerified = opts.ageVerified18Plus === true;
  const isNsfw = Boolean(opts.nsfwRequested || NSFW_INTENT_RE.test(userGoal));

  const [settings, bundle, companion] = await Promise.all([
    getSettings(),
    getProjectBundle(opts.projectId).catch(() => null),
    probeCompanionHealth(),
  ]);
  const readiness = await resolveProviderReadiness(settings);
  const installedModels = listInstalledModels();
  const activeStack = loadActiveProjectLoras(opts.projectId);

  const planId = `coach_plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  // 18+ age gate BEFORE querying Civitai NSFW or crafting adult prompts
  if (isNsfw && !ageVerified) {
    return {
      id: planId,
      projectId: opts.projectId,
      userGoal,
      summary: "18+ age verification is required before planning uncensored NSFW LoRAs or prompts.",
      goalType: "video_clip",
      assetMode,
      isNsfw: true,
      requiresAgeVerification: true,
      aspectRatio: "16:9",
      durationSec: 4,
      width: 896,
      height: 512,
      includeKeyframe: true,
      includeVideo: true,
      includeVoiceover: false,
      voiceoverScript: "",
      recommendedImageModelId: "local-mlx-zimage",
      recommendedVideoModelId: "local-mlx-ltx23",
      recommendedVoiceModelId: "local-neural-edge-tts",
      cameraRig: {
        cameraBodyId: "arri_alexa_65",
        lensId: "anamorphic",
        focalMm: "35mm",
        apertureId: "f2_0",
        colorGradeId: "chiaroscuro_amber",
        cameraMoveId: "dolly_push",
      },
      positivePrompt: "",
      negativePrompt: "",
      loraRecommendations: [],
      matchedCastNames: [],
      estimatedCostLabel: "$0 (Local MLX)",
      companionStatus: companion,
      steps: [],
      createdAt: new Date().toISOString(),
    };
  }

  const lowGoal = userGoal.toLowerCase();
  const durMatch = userGoal.match(/\b(\d{1,2})\s*(?:s|sec|secs|seconds)\b/i);
  const parsedDur = durMatch ? Number(durMatch[1]) : opts.durationSec || 4;
  const durationSec = Math.min(12, Math.max(4, parsedDur));

  const aspectRatio: CoachPlan["aspectRatio"] = /9:16|vertical|short|tiktok|reel/i.test(lowGoal)
    ? "9:16"
    : /2\.39|anamorphic|cinemascope/i.test(lowGoal)
      ? "2.39:1"
      : "16:9";

  const dims =
    aspectRatio === "9:16"
      ? { width: 512, height: 896 }
      : { width: 896, height: 512 };

  let goalType: CoachPlan["goalType"] = "video_clip";
  if (outputPref !== "auto") {
    goalType = outputPref;
  } else if (/\b(voiceover\s+only|audio\s+only|narration\s+only|tts\s+only|fast\s+3s\s+audio)\b/i.test(lowGoal)) {
    goalType = "voice_narration";
  } else if (/\b(image\s+only|portrait\s+only|poster\s+only|still\s+image|keyframe\s+only)\b/i.test(lowGoal)) {
    goalType = "image_plate";
  } else if (/\b(music\s+video|ravnir|beat-sync|song)\b/i.test(lowGoal)) {
    goalType = "music_video";
  }

  const includeKeyframe = goalType !== "voice_narration";
  const includeVideo = goalType === "video_clip" || goalType === "music_video";
  const includeVoiceover =
    goalType === "voice_narration" || /\b(narrat|voiceover|voice|dialogue|speech)\b/i.test(lowGoal);

  // Select best configured/local models
  const recommendedImageModelId = readiness.fal?.configured
    ? "flux-kontext-pro"
    : companion.mlxReady
      ? "local-mlx-zimage"
      : readiness.gemini?.configured
        ? "imagen-4-ultra"
        : "local-mlx-zimage";

  const recommendedVideoModelId = readiness.higgsfield?.configured
    ? "higgsfield-cinema-4"
    : readiness.gemini?.configured
      ? "veo-3-1"
      : readiness.fal?.configured
        ? "kling-2-6-pro"
        : "local-mlx-ltx23";

  const recommendedVoiceModelId = readiness.elevenlabs?.configured
    ? "elevenlabs-v3"
    : "local-neural-edge-tts";

  // Match Project Cast & Locations
  const matchedCastNames: string[] = [];
  let matchedReferenceImagePath: string | undefined;
  for (const ch of bundle?.characters || []) {
    const firstWord = ch.name.split(/\s+/)[0]?.toLowerCase() || "";
    if (lowGoal.includes(ch.name.toLowerCase()) || (firstWord.length >= 4 && lowGoal.includes(firstWord))) {
      matchedCastNames.push(ch.name);
      if (!matchedReferenceImagePath) {
        matchedReferenceImagePath =
          ch.referenceImages?.front || ch.referenceImages?.threeQuarter || ch.referenceImages?.fullBody;
      }
    }
  }

  // Build LoRA recommendations from installed + activeStack + Civitai
  const loraRecommendations: CoachLoraPlanItem[] = [];
  const seenIds = new Set<string>();

  for (const act of activeStack) {
    if (act.nsfw && !isNsfw) continue;
    seenIds.add(act.id);
    loraRecommendations.push({
      id: act.id,
      name: act.name,
      fileName: act.filename,
      baseModel: act.baseModel,
      sizeMb: 0,
      ratingLabel: act.nsfw ? "X" : "PG",
      nsfw: act.nsfw,
      triggerWords: act.triggerWords || [],
      downloadUrl: act.remoteUrl || "",
      pageUrl: "",
      source: act.source,
      status: act.localPath ? "installed" : "to_download",
      selected: act.enabled,
      localPath: act.localPath,
      weight: act.weight || 0.85,
    });
  }

  for (const inst of installedModels.slice(0, 6)) {
    if (inst.nsfw && !isNsfw) continue;
    if (seenIds.has(inst.id) || loraRecommendations.some((l) => l.fileName === inst.filename)) continue;
    const relevant =
      inst.category === "lora" &&
      (isNsfw === inst.nsfw || lowGoal.includes("detail") || lowGoal.includes("viking") || lowGoal.includes("fantasy"));
    loraRecommendations.push({
      id: inst.id,
      name: inst.name,
      fileName: inst.filename,
      baseModel: inst.baseModel,
      sizeMb: inst.sizeMb,
      ratingLabel: inst.nsfw ? "X" : "PG",
      nsfw: inst.nsfw,
      triggerWords: inst.triggerWords || [],
      downloadUrl: inst.sourceUrl || "",
      pageUrl: inst.sourceUrl || "",
      source: inst.source,
      status: "installed",
      selected: Boolean(relevant && assetMode !== "download_fresh"),
      localPath: inst.absPath,
      weight: inst.defaultWeight || 0.85,
    });
  }

  if (assetMode !== "current_only" && goalType !== "voice_narration") {
    try {
      const civitaiKey = (settings.externalApis?.civitaiApiKey || process.env.CIVITAI_API_KEY || "").trim();
      const q = deriveLoraSearchQuery(userGoal, isNsfw);
      const civ = await searchCivitaiModels({
        query: q,
        modelType: "LORA",
        baseModel: "ALL",
        sort: "Most Downloaded",
        nsfwFilter: isNsfw ? "nsfw_only" : "sfw",
        ageVerified18Plus: ageVerified,
        limit: 8,
        civitaiApiKey: civitaiKey,
      });
      const hasInstalledSelected = loraRecommendations.some((l) => l.status === "installed" && l.selected);
      const rankedItems = rankRemoteLorasByKeywords(civ.items, userGoal);
      for (const item of rankedItems.slice(0, 2)) {
        if (loraRecommendations.some((l) => l.fileName === item.fileName)) continue;
        loraRecommendations.push({
          id: item.id,
          name: item.name,
          fileName: item.fileName,
          baseModel: item.baseModel,
          sizeMb: item.fileSizeMb,
          ratingLabel: item.ratingLabel,
          nsfw: item.nsfw,
          triggerWords: item.trainedWords || [],
          downloadUrl: item.downloadUrl,
          pageUrl: item.pageUrl,
          source: item.source,
          status: "to_download",
          selected: assetMode === "download_fresh" || !hasInstalledSelected,
          weight: 0.85,
        });
      }
    } catch {
      // Graceful fallback when Civitai is unreachable
    }
  }

  const cameraMoveId = /viking|battle|ravnir|action|charge/i.test(lowGoal)
    ? "low_tracking"
    : /orbit|360/i.test(lowGoal)
      ? "orbit_360"
      : /zoom|crash/i.test(lowGoal)
        ? "crash_zoom_in"
        : "dolly_push";

  const colorGradeId = /cyber|neon/i.test(lowGoal)
    ? "neon_noir"
    : /gold|valinor|mythic/i.test(lowGoal)
      ? "valinor_gold"
      : /bleach|steel|storm/i.test(lowGoal)
        ? "bleach_bypass"
        : "chiaroscuro_amber";

  const selectedTriggers = loraRecommendations
    .filter((l) => l.selected)
    .flatMap((l) => l.triggerWords || [])
    .slice(0, 6);

  const aiRefined = await refinePromptWithAi({
    goal: userGoal,
    isNsfw,
    loraNames: loraRecommendations.filter((l) => l.selected).map((l) => l.name),
    triggers: selectedTriggers,
    deepseekKey: (settings.externalApis?.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "").trim(),
    deepseekBase: settings.externalApis?.deepseekBaseUrl,
    deepseekModel: settings.externalApis?.deepseekModel,
  });

  const castSnippet = matchedCastNames.length ? `featuring ${matchedCastNames.join(" and ")}` : "";
  const fallbackPositive = [
    userGoal.replace(/\b\d+\s*(?:s|sec|seconds)\b/gi, "").trim(),
    castSnippet,
    ...selectedTriggers,
    "dramatic chiaroscuro lighting, rich film texture, shallow depth of field, 35mm cinema framing",
  ]
    .filter(Boolean)
    .join(", ");

  const positivePrompt = aiRefined?.positivePrompt?.trim() || fallbackPositive;
  const negativePrompt =
    aiRefined?.negativePrompt?.trim() ||
    (isNsfw
      ? "deformed anatomy, extra limbs, fused fingers, plastic skin, blurry, watermark, signature, text"
      : "wings, blurry, morphing, extra limbs, distorted face, text, watermark");

  const voiceoverScript =
    aiRefined?.voiceoverScript?.trim() ||
    `Through shadow and storm, the legend awakens in ${userGoal.slice(0, 90)}.`;

  const steps: CoachStepState[] = [
    {
      id: "download_loras",
      title: "Prepare & Download LoRAs / Models",
      detail: `${loraRecommendations.filter((l) => l.selected && l.status === "to_download").length} download(s), ${
        loraRecommendations.filter((l) => l.selected && l.status === "installed").length
      } local reuse`,
      status: "pending",
    },
    {
      id: "prepare_prompt",
      title: "Lock Prompts & Project Active Stack",
      detail: "Sync trigger words & camera optics",
      status: "pending",
    },
  ];
  if (includeKeyframe) {
    steps.push({
      id: "generate_keyframe",
      title: `Generate Hero Keyframe (${recommendedImageModelId})`,
      detail: `${dims.width}x${dims.height} visual anchor plate`,
      status: "pending",
    });
  }
  if (includeVideo) {
    steps.push({
      id: "generate_video",
      title: `Render Motion Video (${recommendedVideoModelId})`,
      detail: `${durationSec}s @ ${aspectRatio}`,
      status: "pending",
    });
  }
  if (includeVoiceover) {
    steps.push({
      id: "generate_voice_and_mux",
      title: `Synthesize Voiceover (${recommendedVoiceModelId})${includeVideo ? " & Mux Audio" : ""}`,
      detail: includeVideo ? "Neural TTS + 48kHz FFmpeg mix" : "48kHz Neural Cinema Audio",
      status: "pending",
    });
  }

  const allLocalFree =
    recommendedImageModelId.startsWith("local") &&
    (!includeVideo || recommendedVideoModelId.startsWith("local")) &&
    (!includeVoiceover || recommendedVoiceModelId.startsWith("local"));

  return {
    id: planId,
    projectId: opts.projectId,
    userGoal,
    summary: `${goalType.replace("_", " ").toUpperCase()} · ${durationSec}s (${aspectRatio}) · ${
      loraRecommendations.filter((l) => l.selected).length
    } LoRA(s)`,
    goalType,
    assetMode,
    isNsfw,
    requiresAgeVerification: false,
    aspectRatio,
    durationSec,
    width: dims.width,
    height: dims.height,
    includeKeyframe,
    includeVideo,
    includeVoiceover,
    voiceoverScript,
    recommendedImageModelId,
    recommendedVideoModelId,
    recommendedVoiceModelId,
    cameraRig: {
      cameraBodyId: "arri_alexa_65",
      lensId: "anamorphic",
      focalMm: "35mm",
      apertureId: "f2_0",
      colorGradeId,
      cameraMoveId,
    },
    positivePrompt,
    negativePrompt,
    loraRecommendations,
    matchedCastNames,
    matchedReferenceImagePath,
    estimatedCostLabel: allLocalFree ? "$0.00 (Mac MLX + Neural TTS)" : "API / Hybrid Local",
    companionStatus: companion,
    steps,
    createdAt: new Date().toISOString(),
  };
}

async function runGenerationWithCompanionRetry(
  run: CoachRun,
  stepId: string,
  execFn: () => Promise<RunCinemaGenerationResult>
): Promise<RunCinemaGenerationResult> {
  try {
    return await execFn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes("429") && !/busy/i.test(msg)) {
      throw err;
    }
    const step = run.steps.find((s) => s.id === stepId);
    const t0 = Date.now();
    while (Date.now() - t0 < 120_000) {
      const h = await probeCompanionHealth();
      if (step) {
        step.detail = h.busy
          ? `Waiting for Mac GPU Companion (${h.activeJob || "rendering"})...`
          : "Mac GPU Companion free — resuming render...";
      }
      saveCoachRun(run);
      if (!h.busy) {
        return await execFn();
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    throw new Error("Timed out waiting for Mac GPU Companion slot after 120s.");
  }
}

/**
 * Launch autonomous step-by-step execution for a confirmed CoachPlan.
 */
export function startCoachExecution(opts: {
  projectId: string;
  plan: CoachPlan;
  ageVerified18Plus: boolean;
}): CoachRun {
  const { projectId, plan, ageVerified18Plus } = opts;
  const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const steps: CoachStepState[] = (plan.steps || []).map((s) => ({
    ...s,
    status: "pending",
  }));

  const run: CoachRun = {
    id: runId,
    projectId,
    plan,
    status: "running",
    steps,
    logs: [`[${new Date().toLocaleTimeString()}] Help Coach mission started: "${plan.userGoal.slice(0, 90)}"`],
    outputs: { downloadedLoras: [] },
    startedAt: new Date().toISOString(),
  };
  saveCoachRun(run);

  const setStep = (
    id: string,
    patch: Partial<CoachStepState>,
    logMsg?: string
  ) => {
    const st = run.steps.find((s) => s.id === id);
    if (st) Object.assign(st, patch);
    if (logMsg) run.logs.push(`[${new Date().toLocaleTimeString()}] ${logMsg}`);
    saveCoachRun(run);
  };

  (async () => {
    try {
      const settings = await getSettings();
      const civitaiKey = (settings.externalApis?.civitaiApiKey || process.env.CIVITAI_API_KEY || "").trim();
      const hfToken = (settings.externalApis?.hfToken || process.env.HF_TOKEN || "").trim();

      // STEP 1: Download needed LoRAs or reuse existing
      setStep("download_loras", { status: "running", startedAt: new Date().toISOString(), progressPct: 5 });
      const selectedLoras = (plan.loraRecommendations || []).filter((l) => l.selected && (!l.nsfw || ageVerified18Plus));
      const finalActiveStack: ActiveLoraEntry[] = [];

      for (const l of selectedLoras) {
        if (l.status === "to_download" && l.downloadUrl) {
          try {
            const dl = startBackgroundModelDownload({
              name: l.name,
              downloadUrl: l.downloadUrl,
              fileName: l.fileName,
              category: "lora",
              baseModel: l.baseModel,
              triggerWords: l.triggerWords,
              nsfw: l.nsfw,
              nsfwLevel: l.nsfw ? 8 : 1,
              source: (l.source === "huggingface" ? "huggingface" : "civitai"),
              sourceUrl: l.pageUrl || l.downloadUrl,
              civitaiApiKey: civitaiKey,
              hfToken,
            });
            run.logs.push(`[${new Date().toLocaleTimeString()}] Downloading LoRA: ${l.fileName}`);
            saveCoachRun(run);

            const tStart = Date.now();
            while (Date.now() - tStart < 90_000) {
              const cur = listDownloads().find((d) => d.id === dl.id);
              if (cur) {
                setStep("download_loras", {
                  detail: `Downloading ${l.fileName} (${cur.pct}%)`,
                  progressPct: Math.max(10, cur.pct),
                });
                if (cur.status === "completed") {
                  run.outputs.downloadedLoras.push(l.fileName);
                  const inst = listInstalledModels().find((m) => m.filename === l.fileName);
                  finalActiveStack.push({
                    id: inst?.id || l.id,
                    name: l.name,
                    filename: l.fileName,
                    category: "lora",
                    baseModel: l.baseModel,
                    weight: l.weight || 0.85,
                    clipWeight: l.weight || 0.85,
                    triggerWords: l.triggerWords,
                    enabled: true,
                    injectTriggers: true,
                    nsfw: l.nsfw,
                    localPath: inst?.absPath,
                    remoteUrl: l.downloadUrl,
                    source: "civitai",
                  });
                  break;
                }
                if (cur.status === "failed") {
                  run.logs.push(`[Warning] Skipped ${l.fileName} (${cur.error || "download failed"})`);
                  break;
                }
              }
              await new Promise((r) => setTimeout(r, 1200));
            }
          } catch (dlErr) {
            run.logs.push(`[Warning] Download skipped for ${l.fileName}: ${dlErr instanceof Error ? dlErr.message : String(dlErr)}`);
          }
        } else {
          finalActiveStack.push({
            id: l.id,
            name: l.name,
            filename: l.fileName,
            category: "lora",
            baseModel: l.baseModel,
            weight: l.weight || 0.85,
            clipWeight: l.weight || 0.85,
            triggerWords: l.triggerWords,
            enabled: true,
            injectTriggers: true,
            nsfw: l.nsfw,
            localPath: l.localPath,
            remoteUrl: l.downloadUrl,
            source: "local",
          });
        }
      }
      if (finalActiveStack.length > 0) {
        saveActiveProjectLoras(projectId, finalActiveStack);
      }
      setStep(
        "download_loras",
        {
          status: "done",
          progressPct: 100,
          finishedAt: new Date().toISOString(),
          detail: `${run.outputs.downloadedLoras.length} downloaded · ${finalActiveStack.length} active in stack`,
        },
        `Prepared LoRA stack (${finalActiveStack.length} active).`
      );

      // STEP 2: Lock Prompts
      setStep("prepare_prompt", { status: "running", startedAt: new Date().toISOString() });
      const activeLorasPayload: ActiveLoraPayloadItem[] = finalActiveStack.map((l) => ({
        name: l.name,
        filename: l.filename,
        weight: l.weight,
        clipWeight: l.clipWeight,
        triggerWords: l.triggerWords,
        injectTriggers: l.injectTriggers,
        localPath: l.localPath,
        remoteUrl: l.remoteUrl,
        baseModel: l.baseModel,
      }));
      setStep("prepare_prompt", {
        status: "done",
        progressPct: 100,
        finishedAt: new Date().toISOString(),
        detail: `Prompt ready (${plan.positivePrompt.length} chars)`,
      });

      // STEP 3: Generate Keyframe Image
      if (plan.includeKeyframe) {
        setStep("generate_keyframe", { status: "running", startedAt: new Date().toISOString(), progressPct: 15 });
        const imgRes = await runGenerationWithCompanionRetry(run, "generate_keyframe", () =>
          runExternalCinemaGeneration({
            projectId,
            modelId: plan.recommendedImageModelId,
            basePrompt: plan.positivePrompt,
            ...plan.cameraRig,
            params: {
              width: String(plan.width),
              height: String(plan.height),
              aspect_ratio: plan.aspectRatio === "2.39:1" ? "21:9" : plan.aspectRatio,
              negative_prompt: plan.negativePrompt,
              steps: 8,
            },
            activeLoras: activeLorasPayload,
            settings,
          })
        );
        if (imgRes.relPath) {
          run.outputs.imageRelPath = imgRes.relPath;
          appendCinemaHistory(projectId, imgRes);
        }
        setStep(
          "generate_keyframe",
          {
            status: "done",
            progressPct: 100,
            finishedAt: new Date().toISOString(),
            detail: `Generated via ${imgRes.providerUsed}`,
          },
          `Keyframe image ready: ${imgRes.relPath}`
        );
      }

      // STEP 4: Generate Video
      if (plan.includeVideo) {
        setStep("generate_video", { status: "running", startedAt: new Date().toISOString(), progressPct: 15 });
        const refImg = run.outputs.imageRelPath || plan.matchedReferenceImagePath;
        const vidRes = await runGenerationWithCompanionRetry(run, "generate_video", () =>
          runExternalCinemaGeneration({
            projectId,
            modelId: plan.recommendedVideoModelId,
            basePrompt: plan.positivePrompt,
            ...plan.cameraRig,
            params: {
              durationSec: plan.durationSec,
              duration_sec: String(plan.durationSec),
              duration: String(plan.durationSec),
              width: String(plan.width),
              height: String(plan.height),
              aspect_ratio: plan.aspectRatio,
              ...(refImg ? { image_url: refImg } : {}),
              negative_prompt: plan.negativePrompt,
              steps: 20,
            },
            activeLoras: activeLorasPayload,
            settings,
          })
        );
        if (vidRes.relPath) {
          run.outputs.videoRelPath = vidRes.relPath;
          appendCinemaHistory(projectId, vidRes);
        }
        setStep(
          "generate_video",
          {
            status: "done",
            progressPct: 100,
            finishedAt: new Date().toISOString(),
            detail: vidRes.relPath ? `Rendered via ${vidRes.providerUsed}` : `Dispatched Job ${vidRes.remoteJobId}`,
          },
          `Video ready via ${vidRes.providerUsed}`
        );
      }

      // STEP 5: Generate Voiceover & Mux Audio if Video exists
      if (plan.includeVoiceover && plan.voiceoverScript.trim()) {
        setStep("generate_voice_and_mux", { status: "running", startedAt: new Date().toISOString(), progressPct: 20 });
        const ttsRes = await runExternalCinemaGeneration({
          projectId,
          modelId: plan.recommendedVoiceModelId,
          basePrompt: plan.voiceoverScript,
          params: { voice: "en-GB-ThomasNeural", role_dsp: "narrator", rate: "+0%" },
          settings,
        });
        if (ttsRes.relPath) {
          run.outputs.audioRelPath = ttsRes.relPath;
          appendCinemaHistory(projectId, ttsRes);
        }
        if (run.outputs.videoRelPath && run.outputs.audioRelPath) {
          const vidAbs = path.join(DATA_ROOT, run.outputs.videoRelPath);
          const audAbs = path.join(DATA_ROOT, run.outputs.audioRelPath);
          const muxName = `${run.id}_master_muxed.mp4`;
          const muxRel = path.posix.join("projects", projectId, "cinema_studio", muxName);
          const muxAbs = path.join(DATA_ROOT, muxRel);
          if (fs.existsSync(vidAbs) && fs.existsSync(audAbs)) {
            await execFileAsync(
              "ffmpeg",
              [
                "-y", "-i", vidAbs, "-i", audAbs,
                "-c:v", "copy", "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k", "-shortest",
                muxAbs,
              ],
              { timeout: 30_000 }
            );
            run.outputs.finalMuxedVideoRelPath = muxRel;
          }
        }
        setStep(
          "generate_voice_and_mux",
          {
            status: "done",
            progressPct: 100,
            finishedAt: new Date().toISOString(),
            detail: run.outputs.finalMuxedVideoRelPath ? "Voiceover + Muxed MP4 complete" : "Neural Voiceover audio complete",
          },
          `Voiceover complete: ${ttsRes.relPath}`
        );
      }

      run.status = "completed";
      run.finishedAt = new Date().toISOString();
      run.logs.push(`[${new Date().toLocaleTimeString()}] Help Coach mission completed cleanly!`);
      saveCoachRun(run);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      run.status = "failed";
      run.error = msg;
      run.finishedAt = new Date().toISOString();
      const runningStep = run.steps.find((s) => s.status === "running");
      if (runningStep) {
        runningStep.status = "failed";
        runningStep.error = msg;
        runningStep.finishedAt = new Date().toISOString();
      }
      run.logs.push(`[ERROR] ${msg}`);
      saveCoachRun(run);
    }
  })();

  return run;
}

/**
 * Multi-step native tool-calling Help Coach agent using DeepSeek, OpenAI, or Ollama
 * backed by the exact same 10 MovieTime MCP Studio tools.
 */
export async function startCoachAgentRun(opts: {
  projectId: string;
  userGoal: string;
  backend?: "auto" | "codex" | "deepseek" | "deepseek_r1" | "openai" | "ollama";
  ageVerified18Plus?: boolean;
  nsfwRequested?: boolean;
}): Promise<CoachRun> {
  const userGoal = (opts.userGoal || "").trim();
  if (!userGoal) throw new SafetyBlockError("Provide a goal for the Autonomous Tool Agent.");
  if (HARD_SAFETY_BLOCK_RE.test(userGoal)) {
    throw new SafetyBlockError(
      "Blocked by mandatory safety policy: minor/underage and non-consensual content are strictly prohibited."
    );
  }
  const ageVerified = opts.ageVerified18Plus === true;
  const isNsfw = Boolean(opts.nsfwRequested || NSFW_INTENT_RE.test(userGoal));
  if (isNsfw && !ageVerified) {
    throw new Error("18+ age verification is required before running NSFW agent workflows.");
  }

  const [settings, ollama, companion, codexBin] = await Promise.all([
    getSettings(),
    probeOllamaTools(),
    probeCompanionHealth(),
    Promise.resolve(findCoachCodexBin()),
  ]);
  const dsKey = (settings.externalApis?.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "").trim();
  const dsBase = (settings.externalApis?.deepseekBaseUrl || process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, "");
  const dsModel = (settings.externalApis?.deepseekModel || process.env.DEEPSEEK_MODEL || "deepseek-chat").trim();
  const oaKey = (settings.externalApis?.openaiApiKey || process.env.OPENAI_API_KEY || "").trim();

  const reqBackend = opts.backend || "auto";
  let backendUsed: "codex" | "deepseek" | "openai" | "ollama";
  let modelUsed: string;

  if (reqBackend === "codex") {
    if (codexBin) {
      backendUsed = "codex";
      modelUsed = "codex-subscription";
    } else if (oaKey) {
      backendUsed = "openai";
      modelUsed = "gpt-4o";
    } else {
      throw new Error("Codex CLI is not installed and no OPENAI_API_KEY is set.");
    }
  } else if (reqBackend === "deepseek" || reqBackend === "deepseek_r1") {
    if (!dsKey && ollama.available && ollama.preferredToolModel) {
      backendUsed = "ollama";
      modelUsed = ollama.preferredToolModel;
    } else if (!dsKey) {
      throw new Error("Missing DEEPSEEK_API_KEY in Settings -> Models.");
    } else {
      backendUsed = "deepseek";
      modelUsed = reqBackend === "deepseek_r1" ? "deepseek-reasoner" : dsModel;
    }
  } else if (reqBackend === "openai") {
    if (!oaKey) throw new Error("Missing OPENAI_API_KEY in Settings -> Models.");
    backendUsed = "openai";
    modelUsed = "gpt-4o";
  } else if (reqBackend === "ollama") {
    if (!ollama.available || !ollama.preferredToolModel) {
      throw new Error("Local Ollama (:11434) is offline or has no tool-capable model.");
    }
    backendUsed = "ollama";
    modelUsed = ollama.preferredToolModel;
  } else {
    if (dsKey) {
      backendUsed = "deepseek";
      modelUsed = dsModel;
    } else if (codexBin) {
      backendUsed = "codex";
      modelUsed = "codex-subscription";
    } else if (oaKey) {
      backendUsed = "openai";
      modelUsed = "gpt-4o";
    } else if (ollama.available && ollama.preferredToolModel) {
      backendUsed = "ollama";
      modelUsed = ollama.preferredToolModel;
    } else {
      throw new Error("Configure Codex CLI, DeepSeek/OpenAI API key, or start Local Ollama.");
    }
  }

  const runId = `agent_run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const stubPlan: CoachPlan = {
    id: `agent_plan_${Date.now()}`,
    projectId: opts.projectId,
    userGoal,
    summary: `AUTONOMOUS TOOL AGENT · ${backendUsed.toUpperCase()} (${modelUsed})`,
    goalType: "video_clip",
    assetMode: "smart",
    isNsfw,
    aspectRatio: "16:9",
    durationSec: 4,
    width: 896,
    height: 512,
    includeKeyframe: false,
    includeVideo: false,
    includeVoiceover: false,
    voiceoverScript: "",
    recommendedImageModelId: "local-mlx-zimage",
    recommendedVideoModelId: "local-mlx-ltx23",
    recommendedVoiceModelId: "local-neural-edge-tts",
    cameraRig: {
      cameraBodyId: "arri_alexa_65",
      lensId: "anamorphic",
      focalMm: "35mm",
      apertureId: "f2_0",
      colorGradeId: "chiaroscuro_amber",
      cameraMoveId: "dolly_push",
    },
    positivePrompt: userGoal,
    negativePrompt: "",
    loraRecommendations: [],
    matchedCastNames: [],
    estimatedCostLabel: "$0 Local / Hybrid Tools",
    companionStatus: companion,
    steps: [
      {
        id: "agent_loop",
        title: `Autonomous Agent Reasoning & Tool Execution (${modelUsed})`,
        detail: "Planning first tool call...",
        status: "running",
        progressPct: 10,
      },
    ],
    createdAt: new Date().toISOString(),
  };

  const run: CoachRun = {
    id: runId,
    projectId: opts.projectId,
    plan: stubPlan,
    mode: "agent_tools",
    agentBackend: backendUsed,
    agentModel: modelUsed,
    toolCalls: [],
    status: "running",
    steps: stubPlan.steps,
    logs: [`[${new Date().toLocaleTimeString()}] Autonomous Tool Agent started via ${backendUsed} (${modelUsed}).`],
    outputs: { downloadedLoras: [] },
    startedAt: new Date().toISOString(),
  };
  saveCoachRun(run);

  (async () => {
    try {
      const sysPrompt = `You are MovieTime Studio's Autonomous AI Producer & MCP Tool Agent for project "${opts.projectId}".
You have 10 native Studio tools: inspect GPU/model status, list project cast/assets, search & download LoRAs from Civitai/Hugging Face, stack LoRAs, craft SFW/18+ prompts, build music video shot lists, generate image/video/voiceover media, mux audio, and add videos to Showdown Lab.
Rules:
1. Always inspect studio_get_status first so you know what models/LoRAs and GPUs are actually ready right now (if no cloud key is set for a video/image engine, use '$0' engines: 'local-mlx-zimage' for image, 'local-mlx-ltx23' for video, 'local-neural-edge-tts' for voice).
2. Use the minimum clean set of tool calls to fulfill the user's request end-to-end, then return a clear final summary of every action and generated file.
3. ${isNsfw && ageVerified ? "18+ Mode is verified active by the user (consensual fictional adult scenes only; never minors/non-consensual)." : "SFW Mode active (keep prompts/LoRAs strictly SFW)."}`;

      const messages: Array<Record<string, unknown>> = [
        { role: "system", content: sysPrompt },
        { role: "user", content: userGoal },
      ];

      if (backendUsed === "codex" && codexBin) {
        const outTxt = path.join(os.tmpdir(), `_mt_coach_codex_${Date.now()}.txt`);
        const toolCatalogText = STUDIO_TOOLS_OPENAI.map((t) => `- ${t.function.name}: ${t.function.description}`).join("\n");
        const codexPrompt = `${sysPrompt}\n\nAvailable Studio Tools:\n${toolCatalogText}\n\nUser Goal: ${userGoal}\n\nRespond with STRICT JSON ONLY: { "summary": "...", "calls": [{ "tool": "studio_get_status", "args": {} }, ...] }`;
        try {
          let raw = "";
          try {
            const { stdout } = await execFileAsync(
              codexBin,
              [
                "exec",
                "--ignore-user-config",
                "--ignore-rules",
                "--skip-git-repo-check",
                "--ephemeral",
                "-s",
                "read-only",
                "-c",
                'model_reasoning_effort="low"',
                "-o",
                outTxt,
                codexPrompt,
              ],
              { cwd: os.tmpdir(), env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${path.join(os.homedir(), ".local", "bin")}:${process.env.PATH || ""}` }, timeout: 25_000 }
            );
            raw = (fs.existsSync(outTxt) ? fs.readFileSync(outTxt, "utf-8") : stdout).trim();
          } catch {
            raw = "";
          }
          const m = raw.match(/\{[\s\S]*\}/);
          const parsed = m ? (JSON.parse(m[0]) as { summary?: string; calls?: Array<{ tool?: string; args?: Record<string, unknown> }> }) : {};
          const plannedCalls = Array.isArray(parsed.calls) && parsed.calls.length
            ? parsed.calls
            : [
                { tool: "studio_get_status", args: {} },
                { tool: "prompt_craft", args: { idea: userGoal, mode: isNsfw && ageVerified ? "nsfw" : "sfw", ageVerified18Plus: ageVerified } },
              ];
          for (const c of plannedCalls.slice(0, 5)) {
            const tName = String(c.tool || "studio_get_status");
            const pArgs = (c.args || {}) as Record<string, unknown>;
            const t0 = Date.now();
            const res = await executeStudioTool(tName, pArgs, { projectId: opts.projectId, ageVerified18Plus: ageVerified });
            const durMs = Date.now() - t0;
            if (res.mediaOutputs) {
              if (res.mediaOutputs.imageRelPath) run.outputs.imageRelPath = res.mediaOutputs.imageRelPath;
              if (res.mediaOutputs.videoRelPath) run.outputs.videoRelPath = res.mediaOutputs.videoRelPath;
              if (res.mediaOutputs.audioRelPath) run.outputs.audioRelPath = res.mediaOutputs.audioRelPath;
              if (res.mediaOutputs.finalMuxedVideoRelPath) run.outputs.finalMuxedVideoRelPath = res.mediaOutputs.finalMuxedVideoRelPath;
              if (res.mediaOutputs.downloadedLora) run.outputs.downloadedLoras.push(res.mediaOutputs.downloadedLora);
            }
            run.toolCalls = [
              ...(run.toolCalls || []),
              {
                id: `codex_${Date.now()}`,
                tool: tName,
                args: pArgs,
                ok: res.ok,
                summary: res.ok ? JSON.stringify(res.data).slice(0, 180) : `Error: ${res.error}`,
                durationMs: durMs,
              },
            ];
          }
          run.agentReply = parsed.summary || `Completed ${(run.toolCalls || []).length} Studio tool calls via Codex Subscription.`;
          run.steps[0].status = "done";
          run.steps[0].progressPct = 100;
          run.steps[0].detail = `Codex ran ${(run.toolCalls || []).length} tool call(s)`;
          run.status = "completed";
          run.finishedAt = new Date().toISOString();
          saveCoachRun(run);
          return;
        } finally {
          fs.rmSync(outTxt, { force: true });
        }
      }

      for (let turn = 0; turn < 6; turn++) {
        let msg: {
          content?: string;
          tool_calls?: Array<{
            id?: string;
            function?: { name?: string; arguments?: string | Record<string, unknown> };
          }>;
        };

        if (backendUsed === "ollama") {
          const res = await fetch("http://127.0.0.1:11434/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: modelUsed,
              stream: false,
              think: false,
              keep_alive: "5m",
              options: { num_ctx: 4096, temperature: 0.25 },
              messages,
              tools: STUDIO_TOOLS_OPENAI,
            }),
            signal: AbortSignal.timeout(75_000),
          });
          const d = (await res.json()) as { message?: typeof msg; error?: string };
          if (!res.ok || !d.message) throw new Error(d.error || `Ollama tool turn failed (${res.status})`);
          msg = d.message;
        } else {
          const endpoint = backendUsed === "deepseek" ? `${dsBase}/chat/completions` : "https://api.openai.com/v1/chat/completions";
          const auth = backendUsed === "deepseek" ? dsKey : oaKey;
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth}` },
            body: JSON.stringify({
              model: modelUsed,
              messages,
              tools: STUDIO_TOOLS_OPENAI,
              stream: false,
              ...(/reasoner|r1/i.test(modelUsed) ? {} : { temperature: 0.3 }),
            }),
            signal: AbortSignal.timeout(75_000),
          });
          const d = (await res.json()) as {
            choices?: Array<{ message?: typeof msg }>;
            error?: { message?: string };
          };
          if (!res.ok || !d.choices?.[0]?.message) {
            throw new Error(d?.error?.message || `${backendUsed} tool turn failed (${res.status})`);
          }
          msg = d.choices[0].message;
        }

        const tCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
        if (tCalls.length === 0) {
          const finalTxt = String(msg.content || "Completed mission cleanly.")
            .replace(/<think>[\s\S]*?<\/think>/gi, "")
            .trim();
          run.agentReply = finalTxt;
          run.steps[0].status = "done";
          run.steps[0].progressPct = 100;
          run.steps[0].detail = `Executed ${run.toolCalls?.length || 0} tool call(s)`;
          run.status = "completed";
          run.finishedAt = new Date().toISOString();
          run.logs.push(`[${new Date().toLocaleTimeString()}] Agent finished cleanly.`);
          saveCoachRun(run);
          return;
        }

        messages.push({
          role: "assistant",
          content: msg.content || "",
          tool_calls: tCalls,
        });

        for (const tc of tCalls) {
          const tName = String(tc.function?.name || "");
          let parsedArgs: Record<string, unknown> = {};
          const rawArg = tc.function?.arguments;
          if (rawArg && typeof rawArg === "object") parsedArgs = rawArg;
          else if (typeof rawArg === "string" && rawArg.trim()) {
            try {
              parsedArgs = JSON.parse(rawArg);
            } catch {
              parsedArgs = {};
            }
          }

          const tcId = tc.id || `tc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
          const t0 = Date.now();
          run.steps[0].detail = `Running tool: ${tName}...`;
          run.steps[0].progressPct = Math.min(90, 15 + (run.toolCalls?.length || 0) * 14);
          run.logs.push(`[${new Date().toLocaleTimeString()}] Tool Call -> ${tName}(${JSON.stringify(parsedArgs).slice(0, 140)})`);
          saveCoachRun(run);

          const res = await executeStudioTool(tName, parsedArgs, {
            projectId: opts.projectId,
            ageVerified18Plus: ageVerified,
          });
          const durMs = Date.now() - t0;

          if (res.mediaOutputs) {
            if (res.mediaOutputs.imageRelPath) run.outputs.imageRelPath = res.mediaOutputs.imageRelPath;
            if (res.mediaOutputs.videoRelPath) run.outputs.videoRelPath = res.mediaOutputs.videoRelPath;
            if (res.mediaOutputs.audioRelPath) run.outputs.audioRelPath = res.mediaOutputs.audioRelPath;
            if (res.mediaOutputs.finalMuxedVideoRelPath) run.outputs.finalMuxedVideoRelPath = res.mediaOutputs.finalMuxedVideoRelPath;
            if (res.mediaOutputs.downloadedLora) run.outputs.downloadedLoras.push(res.mediaOutputs.downloadedLora);
          }

          const summary = res.ok
            ? JSON.stringify(res.data).slice(0, 180)
            : `Error: ${res.error}`;

          run.toolCalls = [
            ...(run.toolCalls || []),
            { id: tcId, tool: tName, args: parsedArgs, ok: res.ok, summary, durationMs: durMs },
          ];
          run.logs.push(`[${new Date().toLocaleTimeString()}] Tool Result (${durMs}ms) <- ${res.ok ? "OK" : res.error}`);
          saveCoachRun(run);

          messages.push(
            backendUsed === "ollama"
              ? { role: "tool", tool_name: tName, content: JSON.stringify(res) }
              : { role: "tool", tool_call_id: tcId, content: JSON.stringify(res) }
          );
        }
      }

      run.agentReply = run.agentReply || "Reached max 6 agent reasoning turns; review tool outputs above.";
      run.steps[0].status = "done";
      run.steps[0].progressPct = 100;
      run.status = "completed";
      run.finishedAt = new Date().toISOString();
      saveCoachRun(run);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      run.status = "failed";
      run.error = msg;
      run.steps[0].status = "failed";
      run.steps[0].error = msg;
      run.finishedAt = new Date().toISOString();
      run.logs.push(`[ERROR] ${msg}`);
      saveCoachRun(run);
    }
  })();

  return run;
}
