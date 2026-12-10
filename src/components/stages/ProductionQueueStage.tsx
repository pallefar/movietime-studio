"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Film,
  Layers,
  Loader2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle } from "@/lib/types";
import { GreenlightPanel } from "./GreenlightPanel";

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
}

export function ProductionQueueStage({
  bundle,
  selectedEpisodeId,
  onSelectEpisode,
  busy,
  onBundleUpdate,
  onRunPipeline,
  onAutoAssembleTimeline,
}: Props) {
  const [batchRunning, setBatchRunning] = useState(false);
  const [expanding, setExpanding] = useState(false);
  const [pacingMode, setPacingMode] = useState<"unabridged" | "feature" | "summary">("unabridged");
  const [heroOnly, setHeroOnly] = useState(false);
  const [batchStatus, setBatchStatus] = useState<string | null>(null);
  const stopFlagRef = useRef(false);

  const shots = bundle.shots.filter((s) => s.episodeId === selectedEpisodeId);
  const heroCount = shots.filter((s) => s.actionPrompt.includes("[HERO MOTION]")).length;
  const visibleShots = heroOnly
    ? shots.filter((s) => s.actionPrompt.includes("[HERO MOTION]"))
    : shots;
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

  return (
    <div className="space-y-5">
      {/* Studio Pre-Production Greenlight Audit */}
      <GreenlightPanel
        projectId={bundle.project.id}
        refreshKey={`${bundle.shots.length}-${totalSeriesReady}-${bundle.characters.length}`}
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
              onChange={(e) => setHeroOnly(e.target.checked)}
              className="accent-[#C84B31]"
            />
            <Sparkles className="h-3 w-3 text-[#C84B31]" />
            Hero Motion Only ({heroCount})
          </label>
        </div>

        <div className="flex items-center gap-2">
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
    </div>
  );
}
