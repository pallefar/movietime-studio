"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Film,
  Layers,
  Loader2,
  Maximize2,
  Mic,
  Package,
  Pause,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle, StudioStage } from "@/lib/types";
import { GreenlightPanel } from "./GreenlightPanel";

interface PackageSplitItem {
  key: string;
  label: string;
  sceneRange: [number, number];
  shotCount: number;
  readyCount: number;
  estMinutes: number;
  scoreStem: string;
  mp4: string;
}

interface PackagePlanPayload {
  episodeNumber: number;
  title: string;
  readyShots: number;
  totalShots: number;
  estimatedMinutes: number;
  splits: PackageSplitItem[];
  shortsPlanned: number;
  scoreStemsUsed: string[];
}

interface Props {
  bundle: ProjectBundle;
  selectedEpisodeId: string;
  onSelectEpisode: (epId: string) => void;
  busy: string | null;
  onBundleUpdate: (b: ProjectBundle) => void;
  onRunPipeline: (
    action: "produce_shot" | "produce_episode",
    extra?: Record<string, unknown>
  ) => Promise<void>;
  onAutoAssembleTimeline: () => Promise<void>;
  onNavigateStage?: (stage: StudioStage) => void;
}

export function ProductionQueueStage({
  bundle,
  selectedEpisodeId,
  onSelectEpisode,
  busy,
  onBundleUpdate,
  onRunPipeline,
  onAutoAssembleTimeline,
  onNavigateStage,
}: Props) {
  const [batchRunning, setBatchRunning] = useState(false);
  const [expanding, setExpanding] = useState(false);
  const [pacingMode, setPacingMode] = useState<"unabridged" | "feature" | "summary">("unabridged");
  const [heroOnly, setHeroOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "ready" | "pending" | "failed" | "hero">("all");
  const [shotQuery, setShotQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [batchStatus, setBatchStatus] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ src: string; title: string; kind: "image" | "video" } | null>(null);
  const [pkgSplits, setPkgSplits] = useState<"auto" | "1" | "2" | "3">("auto");
  const [pkgShorts, setPkgShorts] = useState<number>(4);
  const [pkgScore, setPkgScore] = useState<string>("auto");
  const [pkgBusy, setPkgBusy] = useState<"plan" | "run" | null>(null);
  const [pkgPlan, setPkgPlan] = useState<PackagePlanPayload | null>(null);
  const [pkgMessage, setPkgMessage] = useState<string | null>(null);
  const stopFlagRef = useRef(false);

  const shots = bundle.shots.filter((s) => s.episodeId === selectedEpisodeId);
  const failedShots = shots.filter((s) => s.status === "failed");
  const heroCount = shots.filter((s) => s.actionPrompt.includes("[HERO MOTION]")).length;
  const filteredShots = shots.filter((s) => {
    if (heroOnly && !s.actionPrompt.includes("[HERO MOTION]")) return false;
    if (statusFilter === "hero" && !s.actionPrompt.includes("[HERO MOTION]")) return false;
    if (statusFilter === "ready" && s.status !== "ready") return false;
    if (statusFilter === "pending" && s.status !== "pending" && s.status !== "storyboarded") return false;
    if (statusFilter === "failed" && s.status !== "failed") return false;
    const q = shotQuery.trim().toLowerCase();
    if (q) {
      const hay = `shot ${s.shotNumber} ${s.actionPrompt} ${s.dialogue.map((d) => `${d.characterName} ${d.text}`).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const visibleShots = filteredShots.slice(0, visibleLimit);
  const readyCount = shots.filter((s) => s.status === "ready").length;
  const partRuntimeMin = Math.round(
    shots.reduce((acc, s) => acc + (s.durationSec || 0), 0) / 60
  );
  const totalSeriesShots = bundle.shots.length;
  const totalSeriesReady = bundle.shots.filter((s) => s.status === "ready").length;
  const totalSeriesMin = Math.round(
    bundle.shots.reduce((acc, s) => acc + (s.durationSec || 0), 0) / 60
  );
  const seriesPct =
    totalSeriesShots > 0
      ? Math.round((totalSeriesReady / totalSeriesShots) * 100)
      : 0;

  // Estimate word count for selected Part so user sees expected feature runtime
  const selectedEp = bundle.episodes.find((e) => e.id === selectedEpisodeId);
  const selectedPartWords = (selectedEp?.chapterIds || []).reduce((sum, cid) => {
    const ch = bundle.chapters.find((c) => c.id === cid);
    return sum + (ch?.wordCount || 0);
  }, 0);
  const estPartMin =
    pacingMode === "unabridged"
      ? Math.max(5, Math.round(selectedPartWords / 142))
      : pacingMode === "feature"
      ? Math.max(4, Math.round((selectedPartWords * 0.45) / 142))
      : Math.max(1, (selectedEp?.chapterIds.length || 1) * 1);

  const handleExpand = async (scope: "episode" | "all") => {
    setExpanding(true);
    setBatchStatus(
      scope === "episode"
        ? `Expanding selected Part in ${pacingMode} mode...`
        : `Expanding all parts in ${pacingMode} mode from the book...`
    );
    try {
      const res = await fetch(`/api/projects/${bundle.project.id}/expand-all`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          episodeId: scope === "episode" ? selectedEpisodeId : undefined,
          pacingMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Expand failed");
      if (data.bundle) onBundleUpdate(data.bundle);
      const mins = Math.round((data.totalEstimatedRuntimeSec || 0) / 60);
      setBatchStatus(
        `Expanded ${data.episodesExpanded} part(s) into ${data.totalShotsCreated} shots (~${mins} min total runtime, ${pacingMode} pacing).`
      );
    } catch (err) {
      setBatchStatus(err instanceof Error ? err.message : "Expand failed");
    } finally {
      setExpanding(false);
    }
  };

  const handleResumableBatch = async (scope: "episode" | "all") => {
    stopFlagRef.current = false;
    setBatchRunning(true);
    setBatchStatus(
      scope === "all"
        ? "Running resumable batch production across all parts..."
        : "Producing pending shots for this part..."
    );
    try {
      while (!stopFlagRef.current) {
        const res = await fetch(
          `/api/projects/${bundle.project.id}/produce-batch`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              episodeId: scope === "episode" ? selectedEpisodeId : undefined,
              limit: 4,
              autoAssemble: true,
              heroOnly,
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Batch render failed");
        if (data.bundle) onBundleUpdate(data.bundle);
        setBatchStatus(
          data.remaining > 0
            ? `Rendered batch (${data.produced} shots) — ${data.remaining} remaining...`
            : "All queued shots rendered and timelines assembled!"
        );
        if (!data.remaining || data.remaining <= 0 || data.produced === 0) {
          break;
        }
      }
      if (stopFlagRef.current) {
        setBatchStatus("Paused cleanly — click Resume Batch anytime to continue.");
      }
    } catch (err) {
      setBatchStatus(err instanceof Error ? err.message : "Batch failed");
    } finally {
      setBatchRunning(false);
    }
  };

  const handleRetryFailed = async () => {
    if (failedShots.length === 0) return;
    setBatchRunning(true);
    setBatchStatus(`Retrying ${failedShots.length} failed shot(s)...`);
    try {
      for (let i = 0; i < failedShots.length; i++) {
        setBatchStatus(`Retrying failed shot ${i + 1}/${failedShots.length} (Shot ${failedShots[i].shotNumber})...`);
        await onRunPipeline("produce_shot", { shotId: failedShots[i].id });
      }
      setBatchStatus(`Finished retrying ${failedShots.length} failed shot(s).`);
    } finally {
      setBatchRunning(false);
    }
  };

  const handlePreviewPackagePlan = async () => {
    if (!selectedEp) return;
    setPkgBusy("plan");
    setPkgMessage(null);
    try {
      const res = await fetch(
        `/api/projects/${bundle.project.id}/produce-unified`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "package_plan",
            episodeNumber: selectedEp.episodeNumber,
            splits: pkgSplits,
            shorts: pkgShorts,
            score: pkgScore,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Preview failed");
      setPkgPlan(data as PackagePlanPayload);
    } catch (err) {
      setPkgMessage(err instanceof Error ? err.message : "Preview plan failed");
    } finally {
      setPkgBusy(null);
    }
  };

  const handleRunPackager = async () => {
    if (!selectedEp) return;
    setPkgBusy("run");
    setPkgMessage(null);
    try {
      const res = await fetch(
        `/api/projects/${bundle.project.id}/produce-unified`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "package_episode",
            episodeNumber: selectedEp.episodeNumber,
            splits: pkgSplits,
            shorts: pkgShorts,
            score: pkgScore,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Packager failed");
      if (data.plan) setPkgPlan(data.plan as PackagePlanPayload);
      setPkgMessage(
        data.message ||
          `Started packager PID ${data.pid ?? "?"}${data.logPath ? ` -> ${data.logPath}` : ""}`
      );
    } catch (err) {
      setPkgMessage(err instanceof Error ? err.message : "Packager failed");
    } finally {
      setPkgBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Studio Pre-Production Greenlight Audit */}
      <GreenlightPanel
        projectId={bundle.project.id}
        refreshKey={`${bundle.shots.length}-${totalSeriesReady}-${bundle.characters.length}`}
        onNavigateStage={onNavigateStage}
      />

      {/* Series-Wide Resumable Batch Production Bar */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
              <Layers className="h-3.5 w-3.5 text-[#C84B31]" />
              Full-Series Resumable Production Queue
            </div>
            <p className="mt-0.5 text-xs text-[#5E5C55]">
              {batchStatus ||
                `${totalSeriesReady} of ${totalSeriesShots} shots rendered (~${totalSeriesMin} min total across ${bundle.episodes.length} parts).`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={pacingMode}
              onChange={(e) =>
                setPacingMode(
                  e.target.value as "unabridged" | "feature" | "summary"
                )
              }
              disabled={expanding || batchRunning}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#161614]"
              title="Choose movie length & book fidelity"
            >
              <option value="unabridged">
                Full Unabridged Movie (~{estPartMin} min for this Part)
              </option>
              <option value="feature">
                Standard Feature Cut (~{Math.max(4, Math.round((selectedPartWords * 0.45) / 142))} min)
              </option>
              <option value="summary">
                Quick Preview Cut (~2-3 min)
              </option>
            </select>

            <button
              onClick={() => handleExpand("episode")}
              disabled={expanding || batchRunning || Boolean(busy)}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
            >
              {expanding ? "Expanding..." : "Expand This Part"}
            </button>

            <button
              onClick={() => handleExpand("all")}
              disabled={expanding || batchRunning || Boolean(busy)}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
            >
              Expand All Parts
            </button>

            {batchRunning ? (
              <button
                onClick={() => {
                  stopFlagRef.current = true;
                }}
                className="flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#A93B24]"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause Queue
              </button>
            ) : (
              <button
                onClick={() => handleResumableBatch("all")}
                disabled={
                  totalSeriesShots === 0 ||
                  totalSeriesReady >= totalSeriesShots ||
                  Boolean(busy)
                }
                className="flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" />
                {totalSeriesReady > 0 && totalSeriesReady < totalSeriesShots
                  ? `Resume All Parts (${totalSeriesShots - totalSeriesReady} left)`
                  : "Produce All Parts"}
              </button>
            )}
          </div>
        </div>

        {/* Series Progress Bar */}
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between font-mono text-[11px] text-[#8A877E]">
            <span>
              SERIES COMPLETION ({totalSeriesReady}/{totalSeriesShots} SHOTS)
            </span>
            <span className="font-semibold text-[#161614]">{seriesPct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECE9E2]">
            <div
              style={{ width: `${seriesPct}%` }}
              className="h-full rounded-full bg-[#C84B31] transition-all duration-300"
            />
          </div>
        </div>
      </div>

      {/* Episode-Specific Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E2DA] bg-white px-5 py-3.5">
        <div className="flex items-center gap-3">
          <Film className="h-4 w-4 text-[#C84B31]" />
          <select
            value={selectedEpisodeId}
            onChange={(e) => onSelectEpisode(e.target.value)}
            className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#161614]"
          >
            {bundle.episodes.map((ep) => {
              const epShots = bundle.shots.filter((s) => s.episodeId === ep.id);
              const epReady = epShots.filter((s) => s.status === "ready").length;
              return (
                <option key={ep.id} value={ep.id}>
                  Part {ep.episodeNumber}: {ep.title} ({epReady}/{epShots.length})
                </option>
              );
            })}
          </select>
          <span className="rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 font-mono text-xs text-[#5E5C55]">
            {readyCount} / {shots.length} Ready · ~{partRuntimeMin} min
          </span>

          <label className="flex cursor-pointer items-center gap-1.5 rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#161614]">
            <input
              type="checkbox"
              checked={heroOnly}
              onChange={(e) => {
                setHeroOnly(e.target.checked);
                setVisibleLimit(24);
              }}
              className="accent-[#C84B31]"
            />
            <Sparkles className="h-3 w-3 text-[#C84B31]" />
            Hero Motion Only ({heroCount})
          </label>

          <select
            aria-label="Filter shots by production status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter);
              setVisibleLimit(24);
            }}
            className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#161614]"
          >
            <option value="all">All Status ({shots.length})</option>
            <option value="ready">Ready ({readyCount})</option>
            <option value="pending">Pending ({shots.filter((s) => s.status === "pending" || s.status === "storyboarded").length})</option>
            <option value="failed">Failed ({shots.filter((s) => s.status === "failed").length})</option>
            <option value="hero">Hero Motion ({heroCount})</option>
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#8A877E]" />
            <input
              type="search"
              aria-label="Search shots"
              value={shotQuery}
              onChange={(e) => {
                setShotQuery(e.target.value);
                setVisibleLimit(24);
              }}
              placeholder="Search shot, character..."
              className="w-40 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] py-1 pl-7 pr-2.5 text-xs text-[#161614] placeholder:text-[#8A877E] focus:border-[#161614] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {failedShots.length > 0 && (
            <button
              type="button"
              onClick={handleRetryFailed}
              disabled={batchRunning || Boolean(busy)}
              className="flex items-center gap-1.5 rounded-md border border-[#E5C9C2] bg-[#FDF6F4] px-3 py-1.5 text-xs font-semibold text-[#C84B31] hover:bg-[#C84B31] hover:text-white disabled:opacity-40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Failed ({failedShots.length})
            </button>
          )}
          <button
            onClick={() => handleResumableBatch("episode")}
            disabled={shots.length === 0 || batchRunning || Boolean(busy)}
            className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614] disabled:opacity-40"
          >
            {batchRunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C84B31]" />
            ) : (
              <Play className="h-3.5 w-3.5 text-[#C84B31]" />
            )}
            Produce This Part
          </button>

          <button
            onClick={onAutoAssembleTimeline}
            disabled={readyCount === 0 || Boolean(busy)}
            className="flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
          >
            Open in NLE Timeline
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Universal Episode Packager (Parts 1–9) */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
              <Package className="h-3.5 w-3.5 text-[#C84B31]" />
              Universal Episode Packager (Parts 1–9 · -14 LUFS Master + Shorts)
            </div>
            <p className="mt-0.5 text-xs text-[#5E5C55]">
              Auto-splits long features into balanced A/B/C acts at scene boundaries, matches 10 stereo orchestral/foley stems, burns intros &amp; .srt captions, and cuts 9:16 Vertical Shorts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={pkgSplits}
              onChange={(e) => setPkgSplits(e.target.value as "auto" | "1" | "2" | "3")}
              disabled={pkgBusy !== null}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#161614]"
              title="Split Mode"
            >
              <option value="auto">Auto A/B/C by Runtime</option>
              <option value="1">Single Master Cut</option>
              <option value="2">2-Part Split (A / B)</option>
              <option value="3">3-Part Trilogy (A / B / C)</option>
            </select>

            <select
              value={pkgScore}
              onChange={(e) => setPkgScore(e.target.value)}
              disabled={pkgBusy !== null}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#161614]"
              title="Score & Foley Stem"
            >
              <option value="auto">Auto Scene-Mood Match (10 Stems)</option>
              <option value="valinor_harp">Valinor Harp &amp; Strings</option>
              <option value="rain_hearth">Rain &amp; Stone Hearth</option>
              <option value="battle_wind">Highland Battle Wind</option>
              <option value="doriath_starlight">Doriath Starlight</option>
              <option value="angband_iron_dread">Angband Iron Dread</option>
              <option value="dragon_fire_doom">Dragon Fire Doom</option>
              <option value="gondolin_marble_majesty">Gondolin Marble Majesty</option>
              <option value="numenor_sea_tempest">Numenor Sea Tempest</option>
              <option value="forging_rings_mithril">Forging Rings Mithril</option>
              <option value="elven_lament_elegy">Elven Lament Elegy</option>
            </select>

            <select
              value={pkgShorts}
              onChange={(e) => setPkgShorts(Number(e.target.value))}
              disabled={pkgBusy !== null}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#161614]"
              title="Number of 9:16 Vertical Shorts to extract"
            >
              <option value={0}>0 Shorts</option>
              <option value={2}>2 Vertical Shorts</option>
              <option value={4}>4 Vertical Shorts</option>
              <option value={6}>6 Vertical Shorts</option>
            </select>

            <button
              onClick={handlePreviewPackagePlan}
              disabled={!selectedEp || pkgBusy !== null}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
            >
              {pkgBusy === "plan" ? "Previewing..." : "Preview Split & Score Plan"}
            </button>

            <button
              onClick={handleRunPackager}
              disabled={!selectedEp || pkgBusy !== null}
              className="flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#A93B24] disabled:opacity-40"
            >
              {pkgBusy === "run" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Package className="h-3.5 w-3.5" />
              )}
              Package Master + Shorts (-14 LUFS)
            </button>
          </div>
        </div>

        {pkgMessage && (
          <div className="mt-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614]">
            {pkgMessage}
          </div>
        )}

        {pkgPlan && (
          <div className="mt-3 space-y-2 rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#161614]">
                Part {pkgPlan.episodeNumber}: {pkgPlan.title}
              </span>
              <span className="font-mono text-[11px] text-[#5E5C55]">
                {pkgPlan.readyShots}/{pkgPlan.totalShots} ready shots · ~{pkgPlan.estimatedMinutes}m · {pkgPlan.shortsPlanned} Shorts · Stems: {pkgPlan.scoreStemsUsed.join(", ") || "none"}
              </span>
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              {pkgPlan.splits.map((sp) => (
                <div
                  key={sp.key}
                  className="rounded border border-[#E5E2DA] bg-white p-2.5 text-[11px]"
                >
                  <div className="flex items-center justify-between font-mono font-semibold text-[#C84B31]">
                    <span>{sp.label}</span>
                    <span>Scenes {sp.sceneRange[0]}–{sp.sceneRange[1]}</span>
                  </div>
                  <div className="mt-1 text-[#5E5C55]">
                    {sp.readyCount}/{sp.shotCount} ready · ~{sp.estMinutes}m · Stem:{" "}
                    <strong className="text-[#161614]">{sp.scoreStem}</strong>
                  </div>
                  <div className="mt-1 truncate font-mono text-[10px] text-[#8A877E]">
                    {sp.mp4}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Shot Production Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {visibleShots.map((shot) => (
          <div
            key={shot.id}
            className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white"
          >
            <div className="relative aspect-video bg-[#0B0B0C]">
              {shot.videoPath ? (
                <video
                  src={mediaUrl(shot.proxyPath || shot.videoPath)}
                  poster={shot.storyboardImagePath ? mediaUrl(shot.storyboardImagePath) : undefined}
                  preload="none"
                  controls
                  className="h-full w-full object-contain"
                />
              ) : shot.storyboardImagePath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaUrl(shot.storyboardImagePath)}
                  alt={`Shot ${shot.shotNumber}`}
                  className="h-full w-full object-cover opacity-80"
                />
              ) : null}

              <div className="absolute left-3 top-3 flex items-center gap-2">
                <span className="rounded bg-black/75 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                  SHOT {shot.shotNumber}
                </span>
                {shot.status === "ready" && (
                  <span className="flex items-center gap-1 rounded bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    Ready
                  </span>
                )}
                {shot.status === "rendering" && (
                  <span className="flex items-center gap-1 rounded bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Rendering
                  </span>
                )}
                {shot.status === "failed" && (
                  <span className="flex items-center gap-1 rounded bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-[#9E2A1C]">
                    <AlertTriangle className="h-3 w-3" />
                    Failed
                  </span>
                )}
              </div>
              {(shot.videoPath || shot.storyboardImagePath) && (
                <button
                  type="button"
                  onClick={() =>
                    setPreview({
                      src: mediaUrl(shot.proxyPath || shot.videoPath || shot.storyboardImagePath!) || "",
                      title: `Shot ${shot.shotNumber}`,
                      kind: shot.videoPath ? "video" : "image",
                    })
                  }
                  aria-label={`Expand Shot ${shot.shotNumber}`}
                  className="absolute right-2.5 top-2.5 rounded bg-black/75 p-1.5 text-white hover:bg-[#C84B31]"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs leading-relaxed text-[#5E5C55]">
                  {shot.actionPrompt}
                </p>
                <button
                  onClick={() =>
                    onRunPipeline("produce_shot", { shotId: shot.id })
                  }
                  disabled={Boolean(busy) || batchRunning}
                  className="flex shrink-0 items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-[11px] font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
                >
                  <RefreshCw className="h-3 w-3" />
                  {shot.videoPath ? "Re-render" : "Render"}
                </button>
              </div>

              {shot.error && (
                <div className="rounded border border-[#E7B7AE] bg-[#FDF2F0] p-2 text-[11px] text-[#9E2A1C]">
                  {shot.error}
                </div>
              )}

              {shot.dialogue.length > 0 && (
                <div className="space-y-2 border-t border-[#F0EEE8] pt-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#161614]">
                    <Mic className="h-3.5 w-3.5 text-[#C84B31]" />
                    Spoken Dialogue / Narration
                  </div>
                  {shot.dialogue.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#ECE9E2] bg-[#FAF9F6] px-2.5 py-1.5 text-xs"
                    >
                      <span className="text-[#5E5C55]">
                        <strong className="text-[#161614]">
                          {d.characterName}:
                        </strong>{" "}
                        {d.text}
                      </span>
                      {d.audioPath && (
                        <audio
                          src={mediaUrl(d.audioPath)}
                          controls
                          className="h-7 w-44"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {filteredShots.length > visibleShots.length && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setVisibleLimit((v) => v + 24)}
            className="rounded-md border border-[#E5E2DA] bg-white px-4 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
          >
            Load 24 More ({visibleShots.length}/{filteredShots.length})
          </button>
          <button
            type="button"
            onClick={() => setVisibleLimit(filteredShots.length)}
            className="rounded-md bg-[#161614] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C84B31]"
          >
            Show All {filteredShots.length} Shots
          </button>
        </div>
      )}

      <MediaPreviewModal
        open={Boolean(preview)}
        src={preview?.src}
        title={preview?.title}
        kind={preview?.kind}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}
