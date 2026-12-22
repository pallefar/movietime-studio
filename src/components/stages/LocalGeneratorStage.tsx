"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Terminal,
  Trophy,
  Users,
  Video,
  Zap,
} from "lucide-react";
import { HiggsfieldDirectorDeck } from "@/components/ui/HiggsfieldDirectorDeck";
import { mediaUrl } from "@/lib/media-url";
import type {
  CharacterReferenceSheets,
  ProjectBundle,
  StudioStage,
} from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  selectedEpisodeId: string;
  onSelectEpisode: (epId: string) => void;
  onBundleUpdate: (b: ProjectBundle) => void;
  onOpenSettings: () => void;
  onNavigateStage?: (stage: StudioStage) => void;
}

interface EngineStatus {
  mfluxReady: boolean;
  mfluxModel: string;
  mfluxQuantize: number;
  ltxBinReady: boolean;
  ltxWeightsReady: boolean;
  ltxModelRepo: string;
  h3BinReady: boolean;
  h3WeightsReady: boolean;
  h3ModelDir: string;
  minimaxKeyReady: boolean;
  minimaxResolution: string;
  vivixKeyReady?: boolean;
  vivixModel?: string;
  vivixResolution?: string;
  vivixMode?: string;
  vivixBalance?: {
    wCredits: number;
    aCredits: number;
    wUsdApprox: number;
    aUsdApprox: number;
  } | null;
  imageProvider: string;
  videoProvider: string;
}

interface LiveGenJob {
  id: string;
  projectId: string;
  slotKey: string;
  kind: "character_angle" | "shot_video";
  targetLabel: string;
  engine: string;
  model: string;
  resolution: string;
  steps: number;
  prompt: string;
  command?: string;
  status: "queued" | "running" | "completed" | "failed";
  phase: string;
  progressPct: number;
  startedAt: number;
  finishedAt?: number;
  recentLogs: string[];
  outputPath?: string;
  error?: string;
}

const ANGLES: Array<{
  key: keyof CharacterReferenceSheets;
  label: string;
}> = [
  { key: "front", label: "Front" },
  { key: "threeQuarter", label: "3/4" },
  { key: "profile", label: "Profile" },
  { key: "expressions", label: "Expressions" },
  { key: "fullBody", label: "Full Body" },
  { key: "actionPose", label: "Action" },
];

const isRaster = (p?: string) =>
  Boolean(p && /\.(jpe?g|png|webp)$/i.test(p));

import { VivixFlowPlannerPanel } from "./VivixFlowPlannerPanel";

export function LocalGeneratorStage({
  bundle,
  selectedEpisodeId,
  onSelectEpisode,
  onBundleUpdate,
  onOpenSettings,
  onNavigateStage,
}: Props) {
  const [subTab, setSubTab] = useState<
    "characters" | "keyframes" | "video" | "vivix"
  >("characters");
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [fleetWorkers, setFleetWorkers] = useState<Array<{ id: string; name: string; online?: boolean; busy?: boolean; gpuName?: string }>>([]);
  const [jobs, setJobs] = useState<LiveGenJob[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showDebug, setShowDebug] = useState(true);
  const [kfBusyShotId, setKfBusyShotId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const seenCompletedRef = useRef<Set<string>>(new Set());

  const refreshBundle = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${bundle.project.id}`);
      if (res.ok) {
        onBundleUpdate(await res.json());
      }
    } catch {
      // ignore
    }
  }, [bundle.project.id, onBundleUpdate]);

  const pollJobs = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${bundle.project.id}/gen-jobs`);
      if (!res.ok) return;
      const data = (await res.json()) as { jobs?: LiveGenJob[] };
      const nextJobs = data.jobs || [];
      setJobs(nextJobs);
      setNowMs(Date.now());

      let newlyCompleted = false;
      for (const j of nextJobs) {
        if (j.status === "completed" && !seenCompletedRef.current.has(j.id)) {
          seenCompletedRef.current.add(j.id);
          newlyCompleted = true;
        }
      }
      if (newlyCompleted) {
        await refreshBundle();
      }
    } catch {
      // ignore
    }
  }, [bundle.project.id, refreshBundle]);

  useEffect(() => {
    fetch("/api/local-engines/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setStatus(d);
      })
      .catch(() => {});
    fetch("/api/workers")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.workers) setFleetWorkers(d.workers);
      })
      .catch(() => {});
    pollJobs();
  }, [pollJobs]);

  const runningJobs = jobs.filter(
    (j) => j.status === "running" || j.status === "queued"
  );
  const activeJob = runningJobs[0] || jobs[0] || null;
  const isAnyRunning = runningJobs.length > 0;

  // Poll server every 1.5s while any server-side generation job is active (100% refresh-proof!)
  useEffect(() => {
    if (!isAnyRunning) return;
    const id = window.setInterval(() => {
      pollJobs();
    }, 1500);
    return () => window.clearInterval(id);
  }, [isAnyRunning, pollJobs]);

  // Smooth 1s elapsed timer tick while running
  useEffect(() => {
    if (!isAnyRunning) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isAnyRunning]);

  const completedJobs = jobs.filter((j) => j.status === "completed");
  const failedJobs = jobs.filter((j) => j.status === "failed");
  const avgSec =
    completedJobs.length > 0
      ? Number(
          (
            completedJobs.reduce(
              (sum, j) => sum + ((j.finishedAt || j.startedAt) - j.startedAt) / 1000,
              0
            ) / completedJobs.length
          ).toFixed(1)
        )
      : null;

  const totalCharSlots = bundle.characters.length * ANGLES.length;
  const completedCharSlots = bundle.characters.reduce(
    (sum, c) =>
      sum +
      ANGLES.filter((a) => isRaster(c.referenceImages?.[a.key])).length,
    0
  );
  const missingCharSlots = Math.max(0, totalCharSlots - completedCharSlots);
  const charPct = Math.round(
    (completedCharSlots / Math.max(1, totalCharSlots)) * 100
  );
  const etaMin =
    avgSec && missingCharSlots > 0
      ? Math.max(1, Math.round((avgSec * missingCharSlots) / 60))
      : null;

  const episodeShots = bundle.shots.filter(
    (s) => s.episodeId === selectedEpisodeId
  );
  const heroShots = episodeShots.filter((s) =>
    s.actionPrompt.includes("[HERO MOTION]")
  );

  const triggerServerJob = async (payload: Record<string, unknown>) => {
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/projects/${bundle.project.id}/gen-jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start job");
      if (data.jobs) setJobs(data.jobs);
      setNowMs(Date.now());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to start job");
    }
  };

  const generateShotKeyframes = async (shotId: string) => {
    setKfBusyShotId(shotId);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/projects/${bundle.project.id}/plan-keyframes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            episodeId: selectedEpisodeId,
            shotId,
            generateImages: true,
            limit: 8,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Keyframe generation failed");
      if (data.bundle) onBundleUpdate(data.bundle);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Keyframe generation failed"
      );
    } finally {
      setKfBusyShotId(null);
    }
  };

  const getRunningJobForSlot = (slotKey: string) =>
    runningJobs.find((j) => j.slotKey === slotKey);

  return (
    <div className="space-y-5">
      {/* Unified Backend Workflow Header */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C84B31]">
              <Cpu className="h-3.5 w-3.5" />
              <span>Backend Workflow · Local &amp; Fleet Generator</span>
            </div>
            <h2 className="mt-1 font-editorial text-2xl font-normal text-[#161614]">
              Apple Silicon MLX, Keyframes &amp; Cloud Fleet Dispatch
            </h2>
            <p className="mt-1 max-w-3xl text-xs text-[#5E5C55]">
              Batch-render zero-cost 4-bit MLX character turnarounds, Start/Mid/End keyframes, and LTX-2.3
              video clips, then review cuts inside Production or compare models in Showdown.
            </p>
          </div>
          {onNavigateStage && (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/fleet"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#C84B31]"
              >
                <Zap className="h-3.5 w-3.5 text-[#C84B31]" />
                GPU Fleet ({1 + fleetWorkers.filter((w) => w.online).length} online)
              </Link>
              <button
                type="button"
                onClick={() => onNavigateStage("production")}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
              >
                Open Production Queue <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateStage("showdown")}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#C84B31]/40 bg-[#FDF6F4] px-3 py-1.5 text-xs font-semibold text-[#C84B31] hover:bg-[#C84B31] hover:text-white transition"
              >
                <Trophy className="h-3.5 w-3.5" /> Open Showdown Lab
              </button>
            </div>
          )}
        </div>
      </div>

      <HiggsfieldDirectorDeck bundle={bundle} selectedEpisodeId={selectedEpisodeId} />
      {/* Engine Hardware Status Strip */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#161614]">
              <ImageIcon className="h-3.5 w-3.5 text-[#C84B31]" />
              Apple MLX Image (`mflux`)
            </span>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                status?.mfluxReady
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {status?.mfluxReady ? "READY · $0" : "NOT INSTALLED"}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-[#5E5C55]">
            Model:{" "}
            <strong className="font-mono text-[#161614]">
              {status?.mfluxModel || "z-image-turbo"}
            </strong>{" "}
            ({status?.mfluxQuantize || 4}-bit MLX) · Route:{" "}
            <span className="font-mono">
              {status?.imageProvider || "local_mlx"}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#161614]">
              <Cpu className="h-3.5 w-3.5 text-[#C84B31]" />
              Local LTX-2.3 MLX (`mlx-video`)
            </span>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                status?.ltxBinReady && status?.ltxWeightsReady
                  ? "bg-emerald-50 text-emerald-700"
                  : status?.ltxBinReady
                  ? "bg-amber-50 text-amber-700"
                  : "bg-[#F0EEE8] text-[#5E5C55]"
              }`}
            >
              {status?.ltxBinReady && status?.ltxWeightsReady
                ? "READY · $0/s"
                : status?.ltxBinReady
                ? "INSTALLED · AUTO-DL (~15GB)"
                : "NOT INSTALLED"}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-[#5E5C55]">
            Repo:{" "}
            <strong className="font-mono text-[#161614]">
              {status?.ltxModelRepo || "dgrauet/ltx-2.3-mlx-q4"}
            </strong>{" "}
            · 4-bit MLX · Start/End Keyframes + Native Audio.
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#161614]">
              <Video className="h-3.5 w-3.5 text-[#C84B31]" />
              Vivix W1.2 + A1 Cinema API
            </span>
            <button
              onClick={onOpenSettings}
              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                status?.vivixKeyReady
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-[#E5E2DA] bg-[#FAF9F6] text-[#161614] hover:border-[#161614]"
              }`}
            >
              {status?.vivixKeyReady ? "API READY" : "CONFIGURE"}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-[#5E5C55]">
            <strong className="font-mono text-[#161614]">
              {status?.vivixModel || "vivix-w1.2"}
            </strong>{" "}
            · {status?.vivixResolution || "1080p"} ·{" "}
            <span className="font-mono">{status?.vivixMode || "auto"}</span>
            {status?.vivixBalance
              ? ` · ${status.vivixBalance.wCredits.toLocaleString()} W / ${status.vivixBalance.aCredits.toLocaleString()} A cr`
              : " · 5–15s · First+Last Frame · A1 Lip-Sync"}
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#161614]">
              <Video className="h-3.5 w-3.5 text-[#C84B31]" />
              MiniMax H3 Cloud API
            </span>
            <button
              onClick={onOpenSettings}
              className="rounded-full border border-[#E5E2DA] bg-[#FAF9F6] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#161614] hover:border-[#161614]"
            >
              {status?.minimaxKeyReady ? "KEY CONNECTED" : "CONFIGURE"}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-[#5E5C55]">
            Resolution:{" "}
            <strong className="font-mono text-[#161614]">
              {status?.minimaxResolution || "768P"}
            </strong>{" "}
            · Video route:{" "}
            <span className="font-mono">
              {status?.videoProvider || "antigravity"}
            </span>
          </p>
        </div>
      </div>

      {/* Sub-Tabs & Server-Side Queue Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E2DA] bg-white px-5 py-3.5">
        <div className="flex items-center gap-1 rounded-lg border border-[#E5E2DA] bg-[#F6F5F1] p-0.5">
          <button
            onClick={() => setSubTab("characters")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === "characters"
                ? "bg-white text-[#161614] shadow-xs"
                : "text-[#5E5C55]"
            }`}
          >
            <Users className="h-3.5 w-3.5 text-[#C84B31]" />
            Cast Turnarounds ({completedCharSlots}/{totalCharSlots})
          </button>
          <button
            onClick={() => setSubTab("keyframes")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === "keyframes"
                ? "bg-white text-[#161614] shadow-xs"
                : "text-[#5E5C55]"
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-[#C84B31]" />
            Scene Keyframes ({episodeShots.length} shots)
          </button>
          <button
            onClick={() => setSubTab("video")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === "video"
                ? "bg-white text-[#161614] shadow-xs"
                : "text-[#5E5C55]"
            }`}
          >
            <Film className="h-3.5 w-3.5 text-[#C84B31]" />
            H3 Moving Video ({heroShots.length} Hero)
          </button>
          <button
            onClick={() => setSubTab("vivix")}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              subTab === "vivix"
                ? "bg-white text-[#161614] shadow-xs"
                : "text-[#5E5C55]"
            }`}
          >
            <Video className="h-3.5 w-3.5 text-[#C84B31]" />
            Vivix W1.2 + A1 Flows
          </button>
        </div>

        <div className="flex items-center gap-2">
          {subTab !== "characters" && (
            <select
              value={selectedEpisodeId}
              onChange={(e) => onSelectEpisode(e.target.value)}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-semibold text-[#161614]"
            >
              {bundle.episodes.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  Part {ep.episodeNumber}: {ep.title}
                </option>
              ))}
            </select>
          )}

          {subTab === "characters" &&
            (isAnyRunning ? (
              <button
                onClick={() => triggerServerJob({ action: "abort_queue" })}
                className="flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#A93B24]"
              >
                <Pause className="h-3.5 w-3.5" />
                Stop After Current
              </button>
            ) : (
              <button
                onClick={() =>
                  triggerServerJob({ action: "missing_angles_queue" })
                }
                disabled={missingCharSlots === 0}
                className="flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" />
                Generate All Missing Angles ({missingCharSlots})
              </button>
            ))}
        </div>
      </div>

      {/* Live Generation Analytics + Refresh-Proof Job Inspector + Debug Console */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2">
            <div className="font-mono text-[10px] uppercase text-[#8A877E]">
              Active Server Job (Refresh-Safe)
            </div>
            <div className="mt-0.5 truncate text-xs font-semibold text-[#161614]">
              {activeJob && activeJob.status === "running"
                ? `${activeJob.targetLabel} (${activeJob.progressPct}%)`
                : "Idle — Ready"}
            </div>
          </div>
          <div className="rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2">
            <div className="font-mono text-[10px] uppercase text-[#8A877E]">
              Phase &amp; Engine
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] font-semibold text-[#161614]">
              {activeJob
                ? `${activeJob.phase}`
                : `${status?.mfluxModel || "z-image-turbo"} · 1024×576`}
            </div>
          </div>
          <div className="rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2">
            <div className="font-mono text-[10px] uppercase text-[#8A877E]">
              Elapsed / Avg Speed
            </div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-[#C84B31]">
              {activeJob && activeJob.status === "running"
                ? `${Math.max(0, Math.round((nowMs - activeJob.startedAt) / 1000))}s live`
                : "0s"}{" "}
              ·{" "}
              <span className="text-[#161614]">
                {avgSec ? `${avgSec}s/img` : "—"}
              </span>
            </div>
          </div>
          <div className="rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2">
            <div className="font-mono text-[10px] uppercase text-[#8A877E]">
              Server Session Stats
            </div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-emerald-700">
              {completedJobs.length} ok ·{" "}
              <span className="text-[#9E2A1C]">{failedJobs.length} err</span>
            </div>
          </div>
          <div className="rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2">
            <div className="font-mono text-[10px] uppercase text-[#8A877E]">
              Queue ETA · RAM Guard
            </div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-[#161614]">
              {etaMin ? `~${etaMin}m left` : "—"} · 16GB MLX
            </div>
          </div>
        </div>

        {/* Detailed Active Image Info & Live Debug Stream */}
        {activeJob && (
          <div className="mt-3 rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#161614]">
                {activeJob.status === "running" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C84B31]" />
                ) : activeJob.status === "completed" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Terminal className="h-3.5 w-3.5 text-[#9E2A1C]" />
                )}
                <span>
                  {activeJob.targetLabel} — {activeJob.engine} ·{" "}
                  {activeJob.model} · {activeJob.resolution} · {activeJob.steps}{" "}
                  steps
                </span>
              </div>
              <button
                onClick={() => setShowDebug((v) => !v)}
                className="flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-0.5 font-mono text-[10px] text-[#5E5C55] hover:text-[#161614]"
              >
                <Terminal className="h-3 w-3" />
                {showDebug ? "Hide Debug Logs" : "Show Debug Logs"}
              </button>
            </div>

            <div className="mt-2 space-y-1 text-[11px] text-[#5E5C55]">
              <div>
                <strong className="text-[#161614]">Prompt:</strong>{" "}
                {activeJob.prompt}
              </div>
              {activeJob.command && (
                <div className="truncate font-mono text-[10px] text-[#8A877E]">
                  $ {activeJob.command}
                </div>
              )}
              {activeJob.error && (
                <div className="rounded border border-[#E7B7AE] bg-[#FDF2F0] px-2 py-1 text-[#9E2A1C]">
                  {activeJob.error}
                </div>
              )}
            </div>

            {showDebug && activeJob.recentLogs.length > 0 && (
              <pre className="mt-2 max-h-36 overflow-y-auto rounded bg-[#161614] p-2.5 font-mono text-[10px] leading-relaxed text-neutral-200">
                {activeJob.recentLogs.join("\n")}
              </pre>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="mt-2 rounded border border-[#E7B7AE] bg-[#FDF2F0] px-3 py-2 text-xs text-[#9E2A1C]">
            {errorMsg}
          </div>
        )}
      </div>

      {/* TAB 1: Cast Turnarounds Matrix with Per-Placeholder Live Progress */}
      {subTab === "characters" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E5E2DA] bg-white px-5 py-3">
            <div className="flex items-center justify-between font-mono text-[11px] text-[#8A877E]">
              <span>
                CAST TURNAROUND COMPLETION ({completedCharSlots}/
                {totalCharSlots} ANGLES)
              </span>
              <span className="font-semibold text-[#161614]">{charPct}%</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#ECE9E2]">
              <div
                style={{ width: `${charPct}%` }}
                className="h-full rounded-full bg-[#C84B31] transition-all duration-300"
              />
            </div>
          </div>

          <div className="space-y-3">
            {bundle.characters.map((ch) => {
              const doneCount = ANGLES.filter((a) =>
                isRaster(ch.referenceImages?.[a.key])
              ).length;
              return (
                <div
                  key={ch.id}
                  className="rounded-xl border border-[#E5E2DA] bg-white p-4"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <span className="text-sm font-semibold text-[#161614]">
                        {ch.name}
                      </span>
                      <span className="ml-2 rounded bg-[#F6F5F1] px-2 py-0.5 font-mono text-[10px] text-[#5E5C55]">
                        {ch.role} · {doneCount}/6 Angles
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    {ANGLES.map((a) => {
                      const imgPath = ch.referenceImages?.[a.key];
                      const hasImg = isRaster(imgPath);
                      const slotKey = `char:${ch.id}:${a.key}`;
                      const liveJob = getRunningJobForSlot(slotKey);
                      const isGenerating = Boolean(liveJob);
                      const elapsed = liveJob
                        ? Math.max(
                            0,
                            Math.round((nowMs - liveJob.startedAt) / 1000)
                          )
                        : 0;

                      return (
                        <div
                          key={a.key}
                          className={`relative overflow-hidden rounded-lg border ${
                            isGenerating
                              ? "border-[#C84B31] bg-[#FDF6F4]"
                              : hasImg
                              ? "border-[#E5E2DA] bg-[#161614]"
                              : "border-dashed border-[#D6D2C7] bg-[#FAF9F6]"
                          }`}
                        >
                          <div className="relative aspect-video w-full">
                            {hasImg && !isGenerating && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={mediaUrl(imgPath!)}
                                alt={`${ch.name} · ${a.label}`}
                                className="h-full w-full cursor-zoom-in object-cover"
                              />
                            )}

                            {/* Refresh-Proof Live Per-Placeholder Generating Overlay */}
                            {isGenerating && liveJob && (
                              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#FDF6F4]/95 p-2 text-center">
                                <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
                                <div className="font-mono text-[10px] font-semibold text-[#C84B31]">
                                  {liveJob.progressPct}% · {elapsed}s
                                </div>
                                <div className="w-full truncate px-1 text-[9px] font-medium text-[#5E5C55]">
                                  {liveJob.phase}
                                </div>
                                <div className="h-1 w-4/5 overflow-hidden rounded-full bg-[#E5C9C2]">
                                  <div
                                    style={{ width: `${liveJob.progressPct}%` }}
                                    className="h-full rounded-full bg-[#C84B31] transition-all duration-300"
                                  />
                                </div>
                              </div>
                            )}

                            {/* Empty Placeholder Action */}
                            {!hasImg && !isGenerating && (
                              <div className="flex h-full flex-col items-center justify-center gap-1.5 p-2 text-center">
                                <Sparkles className="h-4 w-4 text-[#B5B0A4]" />
                                <button
                                  onClick={() =>
                                    triggerServerJob({
                                      action: "character_angle",
                                      characterId: ch.id,
                                      angle: a.key,
                                    })
                                  }
                                  disabled={isAnyRunning}
                                  className="rounded border border-[#DDD9CE] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#161614] hover:border-[#161614] disabled:opacity-40"
                                >
                                  Generate
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between border-t border-[#ECE9E2] bg-white px-2 py-1">
                            <span className="font-mono text-[10px] font-medium text-[#5E5C55]">
                              {a.label}
                            </span>
                            {hasImg && !isGenerating && (
                              <button
                                onClick={() =>
                                  triggerServerJob({
                                    action: "character_angle",
                                    characterId: ch.id,
                                    angle: a.key,
                                  })
                                }
                                disabled={isAnyRunning}
                                className="text-[#8A877E] hover:text-[#161614] disabled:opacity-40"
                                title="Regenerate this angle"
                              >
                                <RefreshCw className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Scene Keyframes (Start -> Mid -> End) */}
      {subTab === "keyframes" && (
        <div className="space-y-3">
          {episodeShots.slice(0, 40).map((shot) => {
            const isGenerating = kfBusyShotId === shot.id;
            const kfs = shot.keyframes || [];
            return (
              <div
                key={shot.id}
                className="rounded-xl border border-[#E5E2DA] bg-white p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#C84B31]">
                      SHOT {shot.shotNumber}
                    </span>
                    <span className="ml-2 text-xs text-[#5E5C55]">
                      {shot.durationSec}s · {kfs.length} keyframes planned
                    </span>
                  </div>
                  <button
                    onClick={() => generateShotKeyframes(shot.id)}
                    disabled={Boolean(kfBusyShotId) || isAnyRunning}
                    className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1 text-xs font-semibold text-[#161614] hover:border-[#161614] disabled:opacity-40"
                  >
                    {isGenerating ? (
                      <Loader2 className="h-3 w-3 animate-spin text-[#C84B31]" />
                    ) : (
                      <Sparkles className="h-3 w-3 text-[#C84B31]" />
                    )}
                    {isGenerating ? "Generating..." : "Generate Keyframes"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                  {kfs.map((kf) => {
                    const hasKfImg = isRaster(kf.imagePath);
                    return (
                      <div
                        key={kf.id}
                        className="overflow-hidden rounded-lg border border-[#ECE9E2] bg-[#FAF9F6]"
                      >
                        <div className="relative aspect-video bg-[#EFECE6]">
                          {hasKfImg ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={mediaUrl(kf.imagePath!)}
                              alt={`Shot ${shot.shotNumber} KF ${kf.index}`}
                              className="h-full w-full cursor-zoom-in object-cover"
                            />
                          ) : isGenerating ? (
                            <div className="flex h-full flex-col items-center justify-center gap-1 bg-[#FDF6F4] p-2">
                              <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
                              <span className="font-mono text-[9px] font-semibold text-[#C84B31]">
                                MLX RENDER
                              </span>
                            </div>
                          ) : (
                            <div className="flex h-full items-center justify-center font-mono text-[10px] text-[#8A877E]">
                              KF {kf.index} · {kf.timeSec}s
                            </div>
                          )}
                        </div>
                        <div className="p-1.5">
                          <div className="font-mono text-[9px] font-semibold uppercase text-[#C84B31]">
                            {kf.role} @ {kf.timeSec}s
                          </div>
                          <p className="line-clamp-2 text-[10px] text-[#5E5C55]">
                            {kf.prompt}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: H3 Moving Video Generator */}
      {subTab === "video" && (
        <div className="grid gap-4 md:grid-cols-2">
          {heroShots.slice(0, 30).map((shot) => {
            const liveJob = getRunningJobForSlot(`vid:${shot.id}`);
            const isGenerating = Boolean(liveJob);
            const elapsed = liveJob
              ? Math.max(0, Math.round((nowMs - liveJob.startedAt) / 1000))
              : 0;
            return (
              <div
                key={shot.id}
                className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white"
              >
                <div className="relative aspect-video bg-[#0B0B0C]">
                  {isGenerating && liveJob ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 bg-[#161614] p-4 text-center text-white">
                      <Loader2 className="h-6 w-6 animate-spin text-[#C84B31]" />
                      <div className="font-mono text-xs font-semibold">
                        {liveJob.phase} · {elapsed}s
                      </div>
                      <div className="h-1.5 w-1/2 overflow-hidden rounded-full bg-white/15">
                        <div
                          style={{ width: `${liveJob.progressPct}%` }}
                          className="h-full rounded-full bg-[#C84B31] transition-all"
                        />
                      </div>
                    </div>
                  ) : shot.videoPath ? (
                    <video
                      src={mediaUrl(shot.proxyPath || shot.videoPath)}
                      controls
                      preload="metadata"
                      className="h-full w-full object-contain"
                    />
                  ) : null}
                  <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
                    <span className="rounded bg-black/75 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                      SHOT {shot.shotNumber} · {shot.durationSec}s
                    </span>
                    <span className="rounded bg-[#C84B31] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                      HERO MOTION
                    </span>
                  </div>
                </div>
                <div className="flex items-start justify-between gap-3 p-3.5">
                  <p className="line-clamp-2 text-xs text-[#5E5C55]">
                    {shot.actionPrompt}
                  </p>
                  <button
                    onClick={() =>
                      triggerServerJob({
                        action: "shot_video",
                        shotId: shot.id,
                        shotNumber: shot.shotNumber,
                      })
                    }
                    disabled={isAnyRunning}
                    className="flex shrink-0 items-center gap-1 rounded-md bg-[#161614] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
                  >
                    <Video className="h-3 w-3" />
                    Render H3
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === "vivix" && (
        <VivixFlowPlannerPanel
          projectId={bundle.project.id}
          episodeId={selectedEpisodeId}
          episodeNumber={
            bundle.episodes.find((e) => e.id === selectedEpisodeId)
              ?.episodeNumber || 7
          }
        />
      )}
    </div>
  );
}
