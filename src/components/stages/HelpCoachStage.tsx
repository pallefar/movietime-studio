"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Aperture,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Film,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mic,
  Play,
  Plug,
  RefreshCw,
  Server,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Unlock,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import type {
  CoachAssetMode,
  CoachOutputPreference,
  CoachPlan,
  CoachRun,
} from "@/lib/help-coach-engine";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle, StudioStage } from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  onOpenSettings: () => void;
  onNavigateStage: (stage: StudioStage) => void;
}

interface StarterChip {
  label: string;
  goal: string;
  outputPref: CoachOutputPreference;
  assetMode: CoachAssetMode;
  durationSec: number;
  nsfw?: boolean;
}

const STARTER_CHIPS: StarterChip[] = [
  {
    label: "Viking RAVNIR Battle Clip (4s Mac MLX $0)",
    goal: "Create a 4s Viking berserker dark fantasy storm cliff clip in RAVNIR style with heavy atmosphere and tracking camera",
    outputPref: "video_clip",
    assetMode: "smart",
    durationSec: 4,
  },
  {
    label: "Túrin vs Glaurung Shot (Current Cast + Models)",
    goal: "Create a 4s dramatic shot of Túrin facing Glaurung on the burning bridge using current project cast and models",
    outputPref: "video_clip",
    assetMode: "current_only",
    durationSec: 4,
  },
  {
    label: "Photoreal Portrait + Download Detail LoRA",
    goal: "Find and download the best photorealistic skin detail LoRA from Civitai and render a moody 35mm cinema still portrait",
    outputPref: "image_plate",
    assetMode: "download_fresh",
    durationSec: 4,
  },
  {
    label: "9:16 Vertical Short w/ Narrator Voiceover",
    goal: "Make a 4s 9:16 vertical dark fantasy short with deep dramatic narrator voiceover",
    outputPref: "video_clip",
    assetMode: "smart",
    durationSec: 4,
  },
  {
    label: "Dramatic Voiceover Preview (Fast 3s Audio)",
    goal: "Synthesize a fast dramatic dark fantasy narrator voiceover preview using local neural voice",
    outputPref: "voice_narration",
    assetMode: "current_only",
    durationSec: 4,
  },
  {
    label: "18+ Artistic Boudoir Scene w/ Civitai LoRA",
    goal: "Generate an artistic chiaroscuro 18+ boudoir portrait using uncensored Civitai LoRA and DeepSeek prompt",
    outputPref: "image_plate",
    assetMode: "smart",
    durationSec: 4,
    nsfw: true,
  },
];

const AGE_STORAGE_KEY = "movietime_age_verified_18";

export function HelpCoachStage({ bundle, onOpenSettings, onNavigateStage }: Props) {
  const projectId = bundle.project.id;

  const [loadingInit, setLoadingInit] = useState(true);
  const [planning, setPlanning] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Readiness & Companion state
  const [companion, setCompanion] = useState<{
    online: boolean;
    busy: boolean;
    mlxReady: boolean;
    activeJob?: string | null;
    ramTier?: string;
  }>({ online: false, busy: false, mlxReady: false });
  const [ollama, setOllama] = useState<{ available: boolean; preferredModel: string }>({
    available: false,
    preferredModel: "",
  });
  const [deepseekConfigured, setDeepseekConfigured] = useState(false);
  const [codexAvailable, setCodexAvailable] = useState(false);
  const [installedCount, setInstalledCount] = useState(0);
  const [activeCount, setActiveCount] = useState(0);

  // Goal & preferences
  const [userGoal, setUserGoal] = useState(STARTER_CHIPS[0].goal);
  const [assetMode, setAssetMode] = useState<CoachAssetMode>("smart");
  const [outputPreference, setOutputPreference] = useState<CoachOutputPreference>("auto");
  const [durationSec, setDurationSec] = useState(4);
  const [nsfwRequested, setNsfwRequested] = useState(false);
  const [ageVerified18Plus, setAgeVerified18Plus] = useState(false);

  // 18+ modal
  const [ageModalOpen, setAgeModalOpen] = useState(false);
  const [ageConfirmChecked, setAgeConfirmChecked] = useState(false);
  const [pendingChip, setPendingChip] = useState<StarterChip | null>(null);

  // Plan & Execution Run
  const [plan, setPlan] = useState<CoachPlan | null>(null);
  const [runs, setRuns] = useState<CoachRun[]>([]);
  const [activeRunId, setActiveRunId] = useState<string>("");
  const [activeRun, setActiveRun] = useState<CoachRun | null>(null);
  const [agentBackend, setAgentBackend] = useState<"auto" | "codex" | "deepseek" | "deepseek_r1" | "openai" | "ollama">("auto");
  const [mcpOpen, setMcpOpen] = useState(false);
  const [mcpManifest, setMcpManifest] = useState<{
    httpEndpoint: string;
    stdioCommand: string;
    stdioArgs: string[];
    toolsCount: number;
    clientConfigs?: Record<string, unknown>;
  } | null>(null);
  const [mcpTab, setMcpTab] = useState<"cherry" | "claude" | "codex">("cherry");
  const [mcpTesting, setMcpTesting] = useState(false);
  const [mcpVerifiedTools, setMcpVerifiedTools] = useState<Array<{ name: string; description: string }>>([]);

  useEffect(() => {
    try {
      if (localStorage.getItem(AGE_STORAGE_KEY) === "1") {
        setAgeVerified18Plus(true);
      }
    } catch {}
  }, []);

  const refreshStatus = useCallback(
    async (pollRunId?: string) => {
      try {
        const qs = new URLSearchParams({ projectId });
        if (pollRunId) qs.set("runId", pollRunId);
        const res = await fetch(`/api/help-coach?${qs.toString()}`);
        const d = await res.json();
        if (d.ok) {
          if (d.companion) setCompanion(d.companion);
          if (d.ollama) setOllama(d.ollama);
          setDeepseekConfigured(Boolean(d.deepseekConfigured));
          setCodexAvailable(Boolean(d.codexAvailable));
          setInstalledCount(Number(d.installedLorasCount || 0));
          setActiveCount(Number(d.activeLorasCount || 0));
          if (Array.isArray(d.runs)) setRuns(d.runs);
          if (d.run) {
            setActiveRun(d.run);
          } else if (Array.isArray(d.runs) && d.runs[0] && !activeRunId) {
            setActiveRun(d.runs[0]);
            setActiveRunId(d.runs[0].id);
          }
        }
      } catch {
        setErrorMsg("Failed to refresh Help Coach telemetry.");
      } finally {
        setLoadingInit(false);
      }
    },
    [projectId, activeRunId]
  );

  useEffect(() => {
    refreshStatus();
    fetch("/api/mcp")
      .then((r) => r.json())
      .then((m) => {
        if (m?.ok) setMcpManifest(m);
      })
      .catch(() => {});
  }, [refreshStatus]);

  // Poll live execution every 1.2s while running
  useEffect(() => {
    if (!activeRun || activeRun.status !== "running") return;
    const t = setInterval(() => {
      refreshStatus(activeRun.id);
    }, 1200);
    return () => clearInterval(t);
  }, [activeRun, refreshStatus]);

  useEffect(() => {
    if (!ageModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAgeModalOpen(false);
        setPendingChip(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ageModalOpen]);

  const buildPlan = async (opts?: {
    goal?: string;
    aMode?: CoachAssetMode;
    outPref?: CoachOutputPreference;
    dur?: number;
    nsfw?: boolean;
    verified?: boolean;
    autoExecute?: boolean;
  }) => {
    const targetGoal = (opts?.goal ?? userGoal).trim();
    if (!targetGoal) return;
    const isVerified = opts?.verified ?? ageVerified18Plus;
    const isNsfw = opts?.nsfw ?? nsfwRequested;

    setPlanning(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/help-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "plan",
          projectId,
          userGoal: targetGoal,
          assetMode: opts?.aMode ?? assetMode,
          outputPreference: opts?.outPref ?? outputPreference,
          durationSec: opts?.dur ?? durationSec,
          nsfwRequested: isNsfw,
          ageVerified18Plus: isVerified,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Failed creating coach plan");
      if (d.requiresAgeVerification) {
        setAgeConfirmChecked(false);
        setAgeModalOpen(true);
        return;
      }
      setPlan(d.plan);
      setStatusMsg("Help Coach built a ready-to-launch plan across Studio models & LoRAs.");
      if (opts?.autoExecute && d.plan) {
        await executePlan(d.plan, isVerified);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed building Help Coach plan");
    } finally {
      setPlanning(false);
    }
  };

  const executePlan = async (targetPlan?: CoachPlan, verifiedOverride?: boolean) => {
    const p = targetPlan || plan;
    if (!p) return;
    const isVerified = verifiedOverride ?? ageVerified18Plus;
    if (p.isNsfw && !isVerified) {
      setAgeConfirmChecked(false);
      setAgeModalOpen(true);
      return;
    }

    setLaunching(true);
    setErrorMsg(null);
    setStatusMsg("Help Coach launched autonomous pipeline...");
    try {
      const res = await fetch("/api/help-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "execute",
          projectId,
          plan: p,
          ageVerified18Plus: isVerified,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Execution failed to start");
      setActiveRun(d.run);
      setActiveRunId(d.run.id);
      refreshStatus(d.run.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed starting execution");
    } finally {
      setLaunching(false);
    }
  };

  const launchAutonomousAgent = async (verifiedOverride?: boolean) => {
    const goal = userGoal.trim();
    if (!goal) return;
    const isVerified = verifiedOverride ?? ageVerified18Plus;
    if (nsfwRequested && !isVerified) {
      setAgeConfirmChecked(false);
      setAgeModalOpen(true);
      return;
    }

    setLaunching(true);
    setErrorMsg(null);
    setStatusMsg(`Launched Autonomous Tool Agent (${agentBackend}) across MovieTime MCP tools...`);
    try {
      const res = await fetch("/api/help-coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "agent_run",
          projectId,
          userGoal: goal,
          backend: agentBackend,
          nsfwRequested,
          ageVerified18Plus: isVerified,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw new Error(d.error || "Failed launching autonomous agent");
      setActiveRun(d.run);
      setActiveRunId(d.run.id);
      refreshStatus(d.run.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed launching autonomous agent");
    } finally {
      setLaunching(false);
    }
  };

  const handleTestMcpServer = async () => {
    setMcpTesting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });
      const d = await res.json();
      const tools = (d?.result?.tools || []) as Array<{ name: string; description: string }>;
      setMcpVerifiedTools(tools);
      setStatusMsg(`MovieTime MCP Server live: verified ${tools.length} callable tools.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "MCP ping failed");
    } finally {
      setMcpTesting(false);
    }
  };

  const handleConfirm18Plus = () => {
    if (!ageConfirmChecked) return;
    setAgeVerified18Plus(true);
    try {
      localStorage.setItem(AGE_STORAGE_KEY, "1");
    } catch {}
    setAgeModalOpen(false);
    setNsfwRequested(true);
    if (pendingChip) {
      const c = pendingChip;
      setPendingChip(null);
      setUserGoal(c.goal);
      setAssetMode(c.assetMode);
      setOutputPreference(c.outputPref);
      setDurationSec(c.durationSec);
      buildPlan({
        goal: c.goal,
        aMode: c.assetMode,
        outPref: c.outputPref,
        dur: c.durationSec,
        nsfw: true,
        verified: true,
      });
    } else {
      buildPlan({ nsfw: true, verified: true });
    }
  };

  const handleSendVideoToShowdown = async (run: CoachRun) => {
    const videoRel = run.outputs.finalMuxedVideoRelPath || run.outputs.videoRelPath;
    if (!videoRel) return;
    try {
      const res = await fetch("/api/showdowns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          projectId,
          run: {
            id: `showdown-coach-${run.id}`,
            title: `Help Coach · ${run.plan.userGoal.slice(0, 48)}`,
            sceneSlug: "help-coach",
            description: run.plan.positivePrompt.slice(0, 200),
            createdAt: new Date().toISOString(),
            variants: [
              {
                id: run.id,
                label: `Help Coach (${run.plan.recommendedVideoModelId})`,
                workflow: "Autonomous Help Coach",
                engine: run.plan.recommendedVideoModelId,
                controlMode: `${run.plan.loraRecommendations.filter((l) => l.selected).length} LoRA(s) + DeepSeek Prompt`,
                videoPath: videoRel,
                notes: run.plan.positivePrompt.slice(0, 150),
                score: 9,
              },
            ],
          },
        }),
      });
      if (!res.ok) throw new Error("Failed adding to Showdown Lab");
      onNavigateStage("showdown");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed sending to Showdown");
    }
  };

  const handleDeleteRun = async (runId: string) => {
    const res = await fetch("/api/help-coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_run", projectId, runId }),
    });
    const d = await res.json();
    if (d.ok) {
      setRuns(d.runs || []);
      if (activeRun?.id === runId) {
        setActiveRun(d.runs?.[0] || null);
        setActiveRunId(d.runs?.[0]?.id || "");
      }
    }
  };

  if (loadingInit) {
    return (
      <div className="flex items-center justify-center py-20 text-xs text-[#8A877E] gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
        Auditing MovieTime Studio models, LoRAs &amp; GPU readiness...
      </div>
    );
  }

  return (
    <div className="space-y-5 text-[#161614]">
      {/* Header & Platform Readiness */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C84B31]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Autonomous Studio Help Coach · End-to-End Orchestrator</span>
            </div>
            <h2 className="font-editorial text-2xl font-normal text-[#161614]">
              Tell Me What You Want to Create — I’ll Plan, Fetch LoRAs &amp; Render It
            </h2>
            <p className="max-w-3xl text-xs leading-relaxed text-[#5E5C55]">
              Describe your scene, style, voiceover, or NSFW / adult goal. The Help Coach checks your installed models &amp; project cast,
              downloads any missing LoRAs from <strong>Civitai / Hugging Face</strong> (or reuses current ones), crafts prompts via{" "}
              <strong>DeepSeek AI / local Ollama</strong>, and renders your image, voiceover &amp; video automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#C84B31]" />
              Configure API Keys
            </button>
            <button
              type="button"
              onClick={() => refreshStatus(activeRun?.id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-2 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh Status
            </button>
          </div>
        </div>

        {/* Readiness Pills */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#F0EDE6] pt-3 text-[11px]">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
              companion.online
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55]"
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            {companion.online
              ? `Mac MLX Companion ${companion.ramTier ? `(${companion.ramTier})` : "Ready"}${
                  companion.busy ? ` · Busy: ${companion.activeJob || "rendering"}` : ""
                }`
              : "Mac Companion Offline"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 font-medium text-[#161614]">
            <Layers className="h-3.5 w-3.5 text-[#C84B31]" />
            {installedCount} Installed Models · {activeCount} Active Stack LoRAs
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 font-medium text-[#161614]">
            <Bot className="h-3.5 w-3.5 text-[#C84B31]" />
            {codexAvailable ? "Codex CLI Ready · " : ""}
            {deepseekConfigured
              ? "DeepSeek Cloud AI Ready"
              : ollama.available
                ? `Local Ollama Ready (${ollama.preferredModel})`
                : "Deterministic Prompt Engine Ready"}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold ${
              ageVerified18Plus
                ? "border-[#9E2A1C]/40 bg-[#FDF2F0] text-[#9E2A1C]"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {ageVerified18Plus ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
            {ageVerified18Plus ? "18+ NSFW Mode Unlocked" : "SFW Guard Active"}
          </span>
        </div>
      </div>

      {/* Banners */}
      {statusMsg && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {statusMsg}
          </span>
          <button type="button" onClick={() => setStatusMsg(null)} aria-label="Dismiss notification">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-center justify-between rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-4 py-2.5 text-xs text-[#9E2A1C]">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Goal Composer Card */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-4">
        <div>
          <label htmlFor="hc-goal-input" className="mb-1.5 block text-xs font-semibold text-[#161614]">
            What do you want MovieTime Studio to create for you?
          </label>
          <textarea
            id="hc-goal-input"
            aria-label="Describe what you want MovieTime Studio to create"
            rows={3}
            value={userGoal}
            onChange={(e) => setUserGoal(e.target.value)}
            className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#161614] focus:border-[#161614] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
          />
        </div>

        {/* Starter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A877E] mr-1">
            Quick Missions:
          </span>
          {STARTER_CHIPS.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => {
                if (c.nsfw && !ageVerified18Plus) {
                  setPendingChip(c);
                  setAgeConfirmChecked(false);
                  setAgeModalOpen(true);
                  return;
                }
                setUserGoal(c.goal);
                setAssetMode(c.assetMode);
                setOutputPreference(c.outputPref);
                setDurationSec(c.durationSec);
                setNsfwRequested(Boolean(c.nsfw));
                buildPlan({
                  goal: c.goal,
                  aMode: c.assetMode,
                  outPref: c.outputPref,
                  dur: c.durationSec,
                  nsfw: Boolean(c.nsfw),
                });
              }}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                c.nsfw
                  ? "border-[#9E2A1C]/40 bg-[#FDF2F0] text-[#9E2A1C] hover:border-[#9E2A1C]"
                  : "border-[#E5E2DA] bg-[#FAF9F6] text-[#161614] hover:border-[#C84B31] hover:bg-[#FDF6F4]"
              }`}
            >
              {c.nsfw && !ageVerified18Plus && <Lock className="h-2.5 w-2.5" />}
              {c.label}
            </button>
          ))}
        </div>

        {/* Preferences Row */}
        <div className="grid gap-3 md:grid-cols-12 items-end border-t border-[#F0EDE6] pt-3">
          <div className="md:col-span-4">
            <label htmlFor="hc-asset-mode" className="mb-1 block text-[11px] font-semibold text-[#5E5C55]">
              Models &amp; LoRAs Strategy
            </label>
            <select
              id="hc-asset-mode"
              aria-label="Models and LoRAs Strategy"
              value={assetMode}
              onChange={(e) => setAssetMode(e.target.value as CoachAssetMode)}
              className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#161614]"
            >
              <option value="smart">Smart (Reuse Local + Download Missing Civitai LoRAs)</option>
              <option value="current_only">Use Current Installed Models &amp; LoRAs Only ($0 Fast)</option>
              <option value="download_fresh">Find &amp; Download Best Fresh Civitai LoRAs</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="hc-output-pref" className="mb-1 block text-[11px] font-semibold text-[#5E5C55]">
              Output Format
            </label>
            <select
              id="hc-output-pref"
              aria-label="Output Format"
              value={outputPreference}
              onChange={(e) => setOutputPreference(e.target.value as CoachOutputPreference)}
              className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#161614]"
            >
              <option value="auto">Auto-Detect from Request</option>
              <option value="video_clip">Hero Keyframe + Video Clip</option>
              <option value="image_plate">Hero Keyframe Image Only</option>
              <option value="voice_narration">Neural Voiceover Audio Only</option>
              <option value="music_video">Music Video Beat Scene</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="hc-duration" className="mb-1 block text-[11px] font-semibold text-[#5E5C55]">
              Duration
            </label>
            <select
              id="hc-duration"
              aria-label="Target Duration"
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#161614]"
            >
              <option value={4}>4 seconds</option>
              <option value={5}>5 seconds</option>
              <option value={8}>8 seconds</option>
              <option value={10}>10 seconds</option>
            </select>
          </div>

          <div className="md:col-span-3 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={planning || launching || !userGoal.trim()}
              onClick={() => buildPlan({ autoExecute: false })}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#161614] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:bg-[#FAF9F6] disabled:opacity-50"
            >
              {planning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[#C84B31]" />}
              Build Action Plan
            </button>
            <button
              type="button"
              disabled={planning || launching || !userGoal.trim()}
              onClick={() => buildPlan({ autoExecute: true })}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Auto-Plan &amp; Run Now
            </button>
          </div>
        </div>

        {/* Autonomous Multi-Step Tool-Calling Agent Bar */}
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
          <div className="min-w-[230px] flex-1">
            <label htmlFor="hc-agent-backend" className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]">
              Autonomous Tool-Calling Agent Engine (DeepSeek / OpenAI / Ollama MCP Tools)
            </label>
            <select
              id="hc-agent-backend"
              aria-label="Autonomous Tool-Calling Agent Engine"
              value={agentBackend}
              onChange={(e) => setAgentBackend(e.target.value as typeof agentBackend)}
              className="w-full rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
            >
              <option value="auto">Auto (DeepSeek API -&gt; Codex CLI -&gt; OpenAI -&gt; Local Ollama)</option>
              <option value="codex">OpenAI Codex Subscription (CLI Tool Agent · $0)</option>
              <option value="deepseek">DeepSeek Chat API (deepseek-chat + Tools)</option>
              <option value="deepseek_r1">DeepSeek R1 Reasoner (deepseek-reasoner + Tools)</option>
              <option value="openai">OpenAI GPT-4o (Tool Agent)</option>
              <option value="ollama">Local Ollama Tool Agent (qwen3:8b · $0)</option>
            </select>
          </div>
          <button
            type="button"
            disabled={planning || launching || !userGoal.trim()}
            onClick={() => launchAutonomousAgent()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C84B31] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C84B31]"
          >
            {launching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wrench className="h-3.5 w-3.5 text-[#C84B31]" />}
            Run Autonomous Tool Agent (DeepSeek / MCP)
          </button>
        </div>
      </div>

      {/* Plan Review Card */}
      {plan && (
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0EDE6] pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C84B31]">
                  Execution Blueprint
                </span>
                <span className="rounded-full border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-0.5 font-mono text-[10px] font-semibold">
                  {plan.summary}
                </span>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                  {plan.estimatedCostLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#5E5C55]">
                Models Selected:{" "}
                {plan.includeKeyframe && (
                  <>
                    Image <code>{plan.recommendedImageModelId}</code>
                  </>
                )}
                {plan.includeVideo && (
                  <>
                    {" · "}Video <code>{plan.recommendedVideoModelId}</code>
                  </>
                )}
                {plan.includeVoiceover && (
                  <>
                    {" · "}Voice <code>{plan.recommendedVoiceModelId}</code>
                  </>
                )}
                {plan.matchedCastNames.length > 0 && ` · Matched Cast: ${plan.matchedCastNames.join(", ")}`}
              </p>
            </div>

            <button
              type="button"
              disabled={launching}
              onClick={() => executePlan(plan)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C84B31] disabled:opacity-50"
            >
              {launching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 text-[#C84B31]" />}
              Launch Full Execution Pipeline
            </button>
          </div>

          {/* Selected Models & LoRAs */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[#161614]">
              LoRAs &amp; Models to Reuse or Download ({plan.loraRecommendations.filter((l) => l.selected).length} selected)
            </h3>
            {plan.loraRecommendations.length === 0 ? (
              <p className="text-xs text-[#8A877E]">
                No additional LoRAs needed — running pure base model pipeline.
              </p>
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {plan.loraRecommendations.map((l) => (
                  <label
                    key={l.id}
                    htmlFor={`hc-lora-${l.id}`}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs transition ${
                      l.selected
                        ? "border-[#C84B31] bg-[#FDF6F4]"
                        : "border-[#E5E2DA] bg-[#FAF9F6]"
                    }`}
                  >
                    <input
                      id={`hc-lora-${l.id}`}
                      aria-label={`Select LoRA ${l.name}`}
                      type="checkbox"
                      checked={l.selected}
                      onChange={(e) =>
                        setPlan({
                          ...plan,
                          loraRecommendations: plan.loraRecommendations.map((x) =>
                            x.id === l.id ? { ...x, selected: e.target.checked } : x
                          ),
                        })
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-semibold text-[#161614]">{l.name}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            l.status === "installed"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {l.status === "installed"
                            ? "Installed · Reuse"
                            : `Download (${l.sizeMb || "?"} MB)`}
                        </span>
                        <span className="rounded border border-[#E5E2DA] bg-white px-1.5 py-0.5 font-mono text-[10px]">
                          {l.baseModel}
                        </span>
                      </div>
                      {l.triggerWords.length > 0 && (
                        <p className="mt-0.5 truncate font-mono text-[10px] text-[#5E5C55]">
                          Triggers: {l.triggerWords.slice(0, 4).join(", ")}
                        </p>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Editable Crafted Prompt */}
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="hc-pos-prompt" className="mb-1 block text-[11px] font-semibold text-[#5E5C55]">
                DeepSeek / AI Crafted Positive Prompt
              </label>
              <textarea
                id="hc-pos-prompt"
                aria-label="Crafted Positive Prompt"
                rows={3}
                value={plan.positivePrompt}
                onChange={(e) => setPlan({ ...plan, positivePrompt: e.target.value })}
                className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-2.5 text-xs text-[#161614]"
              />
            </div>
            <div>
              <label htmlFor="hc-neg-prompt" className="mb-1 block text-[11px] font-semibold text-[#5E5C55]">
                Negative Exclusions {plan.includeVoiceover ? "& Voiceover Line" : ""}
              </label>
              <textarea
                id="hc-neg-prompt"
                aria-label="Negative Exclusions"
                rows={2}
                value={plan.negativePrompt}
                onChange={(e) => setPlan({ ...plan, negativePrompt: e.target.value })}
                className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-2 text-xs text-[#161614]"
              />
              {plan.includeVoiceover && (
                <div className="mt-2">
                  <label htmlFor="hc-vo-script" className="mb-1 block text-[10px] font-semibold text-[#5E5C55]">
                    Voiceover Script
                  </label>
                  <input
                    id="hc-vo-script"
                    aria-label="Voiceover Script"
                    type="text"
                    value={plan.voiceoverScript}
                    onChange={(e) => setPlan({ ...plan, voiceoverScript: e.target.value })}
                    className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#161614]"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Live Mission Control & Media Output */}
      {activeRun && (
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EDE6] pb-3">
            <div className="flex items-center gap-2">
              {activeRun.status === "running" ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
              ) : activeRun.status === "completed" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-[#9E2A1C]" />
              )}
              <h3 className="text-sm font-semibold text-[#161614]">
                Live Coach Run · {activeRun.status.toUpperCase()}
              </h3>
              <span className="font-mono text-[10px] text-[#8A877E]">{activeRun.id}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(activeRun.outputs.finalMuxedVideoRelPath || activeRun.outputs.videoRelPath) && (
                <button
                  type="button"
                  onClick={() => handleSendVideoToShowdown(activeRun)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-semibold text-[#161614] hover:border-[#C84B31]"
                >
                  <Trophy className="h-3.5 w-3.5 text-[#C84B31]" /> Send to Showdown
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateStage("cinema_studio")}
                className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-xs font-medium text-[#161614] hover:border-[#161614]"
              >
                <Aperture className="h-3.5 w-3.5 text-[#C84B31]" /> Open Cinema Studio
              </button>
            </div>
          </div>

          {activeRun.error && (
            <div className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] p-3 text-xs text-[#9E2A1C]">
              {activeRun.error}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Step Tracker & Logs */}
            <div className="space-y-2.5 lg:col-span-6">
              {activeRun.steps.map((st) => (
                <div
                  key={st.id}
                  className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-semibold text-[#161614]">
                      {st.status === "done" && <Check className="h-3.5 w-3.5 text-emerald-700" />}
                      {st.status === "running" && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C84B31]" />}
                      {st.status === "pending" && <Download className="h-3.5 w-3.5 text-[#8A877E]" />}
                      {st.status === "failed" && <X className="h-3.5 w-3.5 text-[#9E2A1C]" />}
                      {st.title}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#5E5C55] border border-[#E5E2DA]">
                      {st.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5E5C55]">{st.detail}</p>
                  {typeof st.progressPct === "number" && st.status === "running" && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E2DA]">
                      <div
                        className="h-full bg-[#C84B31] transition-all"
                        style={{ width: `${Math.max(5, st.progressPct)}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}

              <div className="rounded-lg border border-[#E5E2DA] bg-[#161614] p-3 font-mono text-[10px] text-zinc-200 max-h-40 overflow-y-auto space-y-0.5">
                {activeRun.logs.map((ln, idx) => (
                  <div key={idx}>{ln}</div>
                ))}
              </div>

              {/* LLM Tool Calls Trace (Autonomous Agent Mode) */}
              {activeRun.toolCalls && activeRun.toolCalls.length > 0 && (
                <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#161614]">
                    <span className="flex items-center gap-1.5">
                      <Wrench className="h-3.5 w-3.5 text-[#C84B31]" />
                      LLM Tool Calls Trace ({activeRun.toolCalls.length})
                    </span>
                    <span className="font-mono text-[10px] text-[#5E5C55]">
                      {activeRun.agentBackend} · {activeRun.agentModel}
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {activeRun.toolCalls.map((tc) => (
                      <div key={tc.id} className="rounded border border-[#E5E2DA] bg-white p-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[#161614]">{tc.tool}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                              tc.ok ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                            }`}
                          >
                            {tc.ok ? "OK" : "ERR"} · {tc.durationMs}ms
                          </span>
                        </div>
                        <p className="mt-1 truncate font-mono text-[10px] text-[#5E5C55]">{tc.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeRun.agentReply && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-[#161614]">
                  <strong className="mb-1 block text-[11px] uppercase tracking-wider text-emerald-800">
                    Autonomous Producer Summary
                  </strong>
                  {activeRun.agentReply}
                </div>
              )}
            </div>

            {/* Output Media Players */}
            <div className="space-y-3 lg:col-span-6">
              {(activeRun.outputs.finalMuxedVideoRelPath || activeRun.outputs.videoRelPath) && (
                <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#161614]">
                    <span className="flex items-center gap-1.5">
                      <Film className="h-3.5 w-3.5 text-[#C84B31]" />
                      {activeRun.outputs.finalMuxedVideoRelPath ? "Final Muxed Video Master" : "Generated Motion Video"}
                    </span>
                  </div>
                  <video
                    controls
                    playsInline
                    src={mediaUrl(activeRun.outputs.finalMuxedVideoRelPath || activeRun.outputs.videoRelPath)}
                    className="w-full rounded border border-[#E5E2DA] bg-black"
                  />
                </div>
              )}

              {activeRun.outputs.imageRelPath && (
                <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 space-y-2">
                  <div className="text-xs font-semibold text-[#161614]">Hero Keyframe Output</div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mediaUrl(activeRun.outputs.imageRelPath)}
                    alt="Help Coach Keyframe Output"
                    className="max-h-64 w-full rounded border border-[#E5E2DA] object-contain bg-black"
                  />
                </div>
              )}

              {activeRun.outputs.audioRelPath && (
                <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#161614]">
                    <Volume2 className="h-3.5 w-3.5 text-[#C84B31]" />
                    <Mic className="h-3.5 w-3.5 text-[#5E5C55]" />
                    Generated Neural Voiceover
                  </div>
                  <audio controls src={mediaUrl(activeRun.outputs.audioRelPath)} className="w-full" />
                </div>
              )}

              {!activeRun.outputs.imageRelPath &&
                !activeRun.outputs.videoRelPath &&
                !activeRun.outputs.audioRelPath && (
                  <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-[#E5E2DA] bg-[#FAF9F6] text-xs text-[#8A877E]">
                    {activeRun.status === "running"
                      ? "Rendering assets — outputs will appear here live as each step finishes..."
                      : "No media outputs produced in this run."}
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Recent Runs History */}
      {runs.length > 0 && (
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
            Recent Help Coach Missions ({runs.length})
          </h3>
          <div className="grid gap-2 md:grid-cols-2">
            {runs.slice(0, 6).map((r) => (
              <div
                key={r.id}
                className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs ${
                  activeRun?.id === r.id ? "border-[#C84B31] bg-[#FDF6F4]" : "border-[#E5E2DA] bg-[#FAF9F6]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveRun(r);
                    setActiveRunId(r.id);
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate font-semibold text-[#161614]">{r.plan.userGoal}</div>
                  <div className="text-[10px] text-[#5E5C55]">
                    {r.status.toUpperCase()} · {r.plan.summary}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteRun(r.id)}
                  aria-label={`Delete run ${r.id}`}
                  className="rounded p-1 text-[#8A877E] hover:text-[#9E2A1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MovieTime MCP Server Connection Card */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#161614]">
              <Server className="h-4 w-4 text-[#C84B31]" />
              MovieTime MCP Server ({mcpManifest?.toolsCount || 10} Tools · Connect DeepSeek / Claude / Cursor / Codex)
            </h3>
            <p className="text-[11px] text-[#5E5C55]">
              Expose all Studio tools over <strong>Streamable HTTP</strong> (<code>/api/mcp</code>) or <strong>Stdio</strong> (<code>scripts/movietime_mcp_server.mjs</code>) so external LLM apps can drive LoRAs, Civitai, prompts &amp; video renders.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleTestMcpServer}
              disabled={mcpTesting}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#C84B31]"
            >
              {mcpTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plug className="h-3.5 w-3.5 text-[#C84B31]" />}
              Test MCP Ping &amp; List 10 Tools
            </button>
            <button
              type="button"
              onClick={() => setMcpOpen((v) => !v)}
              className="rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              {mcpOpen ? "Hide Configs" : "Show Client Configs"}
            </button>
          </div>
        </div>

        {mcpVerifiedTools.length > 0 && (
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
            {mcpVerifiedTools.map((t) => (
              <div
                key={t.name}
                title={t.description}
                className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-[10px] font-semibold text-emerald-900 truncate"
              >
                ✓ {t.name}
              </div>
            ))}
          </div>
        )}

        {mcpOpen && mcpManifest?.clientConfigs && (
          <div className="space-y-2 border-t border-[#F0EDE6] pt-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["cherry", "Cherry Studio (DeepSeek MCP)"],
                  ["claude", "Claude Desktop / Cursor (Stdio)"],
                  ["codex", "OpenAI Codex CLI (TOML)"],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMcpTab(k)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                    mcpTab === k ? "border-[#161614] bg-[#161614] text-white" : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55]"
                  }`}
                >
                  {lbl}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const cfgText =
                    mcpTab === "cherry"
                      ? JSON.stringify(mcpManifest.clientConfigs?.cherryStudioDeepSeek, null, 2)
                      : mcpTab === "claude"
                        ? JSON.stringify(mcpManifest.clientConfigs?.claudeDesktopOrCursor, null, 2)
                        : String(mcpManifest.clientConfigs?.codexCliToml || "");
                  navigator.clipboard?.writeText(cfgText);
                  setStatusMsg("Copied MCP client configuration to clipboard.");
                }}
                className="ml-auto inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#C84B31]"
              >
                <Copy className="h-3 w-3" /> Copy Snippet
              </button>
            </div>
            <pre className="max-h-48 overflow-auto rounded-lg border border-[#E5E2DA] bg-[#161614] p-3 font-mono text-[10px] text-zinc-100">
              {mcpTab === "cherry"
                ? JSON.stringify(mcpManifest.clientConfigs.cherryStudioDeepSeek, null, 2)
                : mcpTab === "claude"
                  ? JSON.stringify(mcpManifest.clientConfigs.claudeDesktopOrCursor, null, 2)
                  : String(mcpManifest.clientConfigs.codexCliToml || "")}
            </pre>
          </div>
        )}
      </div>

      {/* 18+ Age Verification Modal */}
      {ageModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Dismiss age verification overlay"
            onClick={() => {
              setAgeModalOpen(false);
              setPendingChip(null);
            }}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="18+ Age Verification for Help Coach"
            className="relative z-10 w-full max-w-md rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[#9E2A1C]">
                <ShieldAlert className="h-5 w-5 shrink-0" />
                <h3 className="text-base font-semibold text-[#161614]">18+ Adult Content Verification</h3>
              </div>
              <button
                type="button"
                aria-label="Close age verification dialog"
                onClick={() => {
                  setAgeModalOpen(false);
                  setPendingChip(null);
                }}
                className="rounded p-1 text-[#5E5C55] hover:bg-[#EFECE6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[#5E5C55]">
              Your Help Coach mission touches uncensored 18+ models/LoRAs. Confirm you are at least 18 years old and creating only consensual fictional adult scenes (zero minors, zero non-consensual real-person likenesses).
            </p>
            <label
              htmlFor="hc-age-confirm-cb"
              className="flex cursor-pointer items-start gap-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-xs text-[#161614]"
            >
              <input
                id="hc-age-confirm-cb"
                aria-label="Confirm 18 years or older"
                type="checkbox"
                checked={ageConfirmChecked}
                onChange={(e) => setAgeConfirmChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>I confirm I am 18+ and abide by consenting fictional adult creative standards.</span>
            </label>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAgeModalOpen(false);
                  setPendingChip(null);
                }}
                className="rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#5E5C55]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!ageConfirmChecked}
                onClick={handleConfirm18Plus}
                className="rounded-md bg-[#9E2A1C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#822115] disabled:opacity-40"
              >
                Confirm 18+ &amp; Build Plan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
