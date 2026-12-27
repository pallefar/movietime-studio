"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Box,
  SlidersHorizontal,
  CheckCircle2,
  Film,
  Layers,
  Loader2,
  Mic,
  Package,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { timecode } from "@/components/director/io";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle } from "@/lib/types";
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
  onOpenDirector?: (shotId: string, finish?: boolean) => void;
  onAutoAssembleTimeline: () => Promise<void>;
}

export function ProductionQueueStage({
  bundle,
  selectedEpisodeId,
  onSelectEpisode,
  busy,
  onBundleUpdate,
  onRunPipeline,
  onOpenDirector,
  onAutoAssembleTimeline,
}: Props) {
  const [batchRunning, setBatchRunning] = useState(false);
  const [expanding, setExpanding] = useState(false);
  const [pacingMode, setPacingMode] = useState<"unabridged" | "feature" | "summary">("unabridged");
  const [heroOnly, setHeroOnly] = useState(false);
  const [batchStatus, setBatchStatus] = useState<string | null>(null);
  const [pkgSplits, setPkgSplits] = useState<"auto" | "1" | "2" | "3">("auto");
  const [pkgShorts, setPkgShorts] = useState<number>(4);
  const [pkgScore, setPkgScore] = useState<string>("auto");
  const [pkgBusy, setPkgBusy] = useState<"plan" | "run" | null>(null);
  const [pkgPlan, setPkgPlan] = useState<PackagePlanPayload | null>(null);
  const [pkgMessage, setPkgMessage] = useState<string | null>(null);
  const stopFlagRef = useRef(false);

  const shots = bundle.shots.filter((s) => s.episodeId === selectedEpisodeId);
  const heroCount = shots.filter((s) => s.actionPrompt.includes("[HERO MOTION]")).length;
  const visibleShots = heroOnly
    ? shots.filter((s) => s.actionPrompt.includes("[HERO MOTION]"))
    : shots;
  const readyCount = shots.filter((s) => s.status === "ready").length;
  const runtime = timecode(shots.reduce((acc, s) => acc + s.durationSec, 0));
  const pending = visibleShots.filter((s) => s.status !== "ready").length;
  const totalSeriesShots = bundle.shots.length;
  const totalSeriesReady = bundle.shots.filter((s) => s.status === "ready").length;
  const totalRuntime = timecode(bundle.shots.reduce((acc, s) => acc + s.durationSec, 0));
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
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-editorial text-3xl tracking-tight text-[#161614]">Production queue</h2>
        <span className="text-xs tabular-nums text-[#5E5C55]">
          {readyCount} of {shots.length} ready ·{" "}
          <span className="font-mono" title="Minutes, seconds and frames at 24 fps">{runtime}</span>
        </span>
      </div>
      {batchStatus && (
        <p role="status" className="rounded-lg border border-[#E5E2DA] bg-white px-4 py-3 text-xs text-[#161614]">
          {batchStatus}
        </p>
      )}

      {/* Series-Wide Resumable Batch Production Bar */}
      <details className="open:space-y-4 rounded-xl border border-[#E5E2DA] bg-white px-4 py-3">
        <summary className="cursor-pointer text-xs font-semibold text-[#161614]">
          Series settings &amp; preflight
          <span className="ml-2 font-normal text-[#5E5C55]">
            {totalSeriesReady} of {totalSeriesShots} ready · {seriesPct}%
          </span>
        </summary>
        <GreenlightPanel
          projectId={bundle.project.id}
          refreshKey={`${bundle.shots.length}-${totalSeriesReady}-${bundle.characters.length}`}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
              <Layers className="h-3.5 w-3.5 text-[#C84B31]" />
              Series production
            </div>
            <p className="mt-0.5 text-xs text-[#5E5C55]">
              {bundle.episodes.length} {bundle.episodes.length === 1 ? "part" : "parts"} · {totalRuntime} (24 fps)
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
              className="max-w-[72vw] truncate rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#161614]"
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
      </details>

      {/* Episode-Specific Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E2DA] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <Film className="h-4 w-4 text-[#C84B31]" />
          <select
            aria-label="Production episode"
            value={selectedEpisodeId}
            onChange={(e) => onSelectEpisode(e.target.value)}
            className="max-w-[65vw] truncate rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#161614] sm:max-w-80"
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

          <label className="flex cursor-pointer items-center gap-1.5 rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#161614]">
            <input
              type="checkbox"
              disabled={batchRunning || (!heroOnly && !heroCount)}
              checked={heroOnly}
              onChange={(e) => setHeroOnly(e.target.checked)}
              className="accent-[#C84B31]"
            />
            <Sparkles className="h-3 w-3 text-[#C84B31]" />
            Hero motion only ({heroCount})
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              if (batchRunning) stopFlagRef.current = true;
              else void handleResumableBatch("episode");
            }}
            disabled={!batchRunning && (!pending || expanding || Boolean(busy))}
            title="Produce pending shots and assemble the episode timeline"
            className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614] disabled:opacity-40"
          >
            {batchRunning ? (
              <Pause className="h-3.5 w-3.5 text-[#C84B31]" />
            ) : (
              <Play className="h-3.5 w-3.5 text-[#C84B31]" />
            )}
            {batchRunning ? "Pause queue" : `Produce pending (${pending})`}
          </button>

          <button
            onClick={onAutoAssembleTimeline}
            disabled={readyCount === 0 || batchRunning || expanding || Boolean(busy)}
            title="Build a new edit from the episode shots, replacing the current timeline"
            className="flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
          >
            {bundle.timelines[selectedEpisodeId]?.clips.length ? "Rebuild timeline" : "Assemble timeline"}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Universal Episode Packager (Parts 1–9) */}
      <details className="rounded-xl border border-[#E5E2DA] bg-white px-4 py-3">
        <summary className="cursor-pointer text-xs font-semibold text-[#161614]">
          Episode delivery
          <span className="ml-2 font-normal text-[#5E5C55]">Master, score &amp; vertical shorts</span>
        </summary>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs leading-relaxed text-[#5E5C55]">
            Split the film at scene boundaries, match a score, add captions and cut 9:16 shorts.
          </p>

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
      </details>

      {/* Shot Production Grid */}
      {!visibleShots.length && (
        <div className="rounded-xl border border-dashed border-[#E5E2DA] bg-white p-10 text-center text-sm text-[#5E5C55]">
          {heroOnly ? (
            <button onClick={() => setHeroOnly(false)} className="underline">No hero shots. Show all shots</button>
          ) : "Create shots in Storyboard to start production."}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visibleShots.map((shot) => (
          <div
            key={shot.id}
            className="flex flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-white"
          >
            <div className="relative aspect-video bg-[#10141A]">
              {shot.videoPath ? (
                <video
                  src={mediaUrl(shot.proxyPath || shot.videoPath)}
                  controls
                  playsInline
                  poster={mediaUrl(shot.storyboardImagePath)}
                  preload={shot.shotNumber <= 6 ? "metadata" : "none"}
                  className="h-full w-full object-contain"
                />
              ) : shot.storyboardImagePath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaUrl(shot.storyboardImagePath)}
                  alt={`Shot ${shot.shotNumber}`}
                  className="h-full w-full object-cover opacity-80"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-xs text-white/70">
                  <Film size={24} strokeWidth={1.4} />
                  Awaiting render
                </div>
              )}

              <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
                <span className="rounded bg-black/75 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                  SHOT {shot.shotNumber} · {shot.durationSec}s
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
              <div className="flex flex-wrap items-center gap-2">
                {onOpenDirector && (
                  <button
                    onClick={() => onOpenDirector(shot.id)}
                    disabled={Boolean(busy) || batchRunning || expanding}
                    aria-label={`Edit shot ${shot.shotNumber} in 3D Studio`}
                    className="flex items-center gap-1.5 rounded-md border border-[#C84B31]/50 px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#C84B31] disabled:opacity-40"
                  >
                    <Box className="h-3.5 w-3.5 text-[#C84B31]" /> 3D Studio
                  </button>
                )}
                {onOpenDirector && shot.videoPath && (
                  <button
                    onClick={() => onOpenDirector(shot.id, true)}
                    disabled={Boolean(busy) || batchRunning || expanding}
                    aria-label={`Finish shot ${shot.shotNumber}`}
                    className="flex items-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-80 disabled:opacity-40"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" /> Finish
                  </button>
                )}
                <button
                  onClick={() =>
                    onRunPipeline("produce_shot", { shotId: shot.id })
                  }
                  disabled={Boolean(busy) || batchRunning || expanding}
                  className="ml-auto flex shrink-0 items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
                >
                  <RefreshCw className="h-3 w-3" />
                  {shot.videoPath ? "Re-render" : "Render"}
                </button>
              </div>

              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-[#161614]">{shot.shotType} · {shot.cameraMove}</h3>
                <p className="break-words text-xs leading-relaxed text-[#5E5C55]">{shot.actionPrompt}</p>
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
                    Dialogue &amp; narration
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
