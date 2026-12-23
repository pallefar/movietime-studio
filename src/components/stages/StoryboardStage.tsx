"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  Box,
  Camera,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Code2,
  Dices,
  Film,
  Loader2,
  Maximize2,
  Play,
  Search,
  Square,
  Trophy,
  X,
} from "lucide-react";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import { DirectorDailiesModal } from "@/components/ui/DirectorDailiesModal";
import type {
  CameraMove,
  MotionControlConfig,
  ProjectBundle,
  Shot,
  ShotType,
  StudioStage,
} from "@/lib/types";

interface BeatInfo {
  index: number;
  filename: string;
  relPath: string;
  sizeKb: number;
  updatedAt: string;
}

interface InspectorPayload {
  shot: Shot;
  beats: BeatInfo[];
  filmstripPath: string | null;
}

const CAMERA_PATHS: MotionControlConfig["cameraPath"][] = [
  "Static Locked",
  "Slow Push-In",
  "Slow Pull-Out",
  "Tracking Left",
  "Tracking Right",
  "Orbit Arc",
  "Crane Ascent",
  "Handheld Breath",
  "Whip Pan",
];

const SUBJECT_ACTIONS: MotionControlConfig["subjectAction"][] = [
  "Subtle Breathing & Gaze",
  "Walking / Striding",
  "Dialogue Performance",
  "Sword / Combat Choreography",
  "Cinematic Reveal",
  "Environmental Motion Only",
];

function getShotMotionControl(shot: Shot): MotionControlConfig {
  if (shot.motionControl) return shot.motionControl;
  const isHero = shot.actionPrompt.includes("[HERO MOTION]");
  const hasDialogue = shot.dialogue.some((d) => d.characterName !== "Narrator");
  return {
    cameraPath:
      shot.cameraMove === "Crane"
        ? "Crane Ascent"
        : shot.cameraMove === "Dolly Track"
        ? "Tracking Right"
        : shot.cameraMove === "Pull Out"
        ? "Slow Pull-Out"
        : shot.cameraMove === "Slow Pan"
        ? "Tracking Left"
        : "Slow Push-In",
    motionIntensity: isHero ? 7 : 3,
    subjectAction: hasDialogue
      ? "Dialogue Performance"
      : isHero
      ? "Cinematic Reveal"
      : "Subtle Breathing & Gaze",
    lensFocalMm: shot.shotType === "Close-Up" ? 85 : shot.shotType === "Wide" ? 24 : 50,
    fps: 24,
    seedLock: true,
    lipSyncMode: hasDialogue ? "dialogue" : "narrator_offscreen",
    actionPadSec: hasDialogue ? 1.5 : 0.5,
  };
}

interface Props {
  bundle: ProjectBundle;
  selectedEpisodeId: string;
  onSelectEpisode: (epId: string) => void;
  busy: string | null;
  onBundleUpdate?: (b: ProjectBundle) => void;
  onPatchShot: (shot: Shot) => Promise<void>;
  onRunPipeline: (
    action: "generate_storyboard" | "produce_episode",
    extra?: Record<string, unknown>
  ) => Promise<void>;
  onOpenProduction?: () => void;
  onSelectCharacter?: (characterId: string) => void;
  onNavigateStage?: (stage: StudioStage) => void;
}

const SHOT_TYPES: ShotType[] = [
  "Wide",
  "Medium",
  "Close-Up",
  "Extreme Close-Up",
  "Over-the-Shoulder",
  "Tracking",
  "Aerial",
];

const CAMERA_MOVES: CameraMove[] = [
  "Static",
  "Slow Pan",
  "Push In",
  "Pull Out",
  "Dolly Track",
  "Handheld",
  "Crane",
];

export function StoryboardStage({
  bundle,
  selectedEpisodeId,
  onSelectEpisode,
  busy,
  onBundleUpdate,
  onPatchShot,
  onRunPipeline,
  onOpenProduction,
  onSelectCharacter,
  onNavigateStage,
}: Props) {
  const [expandedPromptId, setExpandedPromptId] = useState<string | null>(null);
  const [loadedPrompts, setLoadedPrompts] = useState<Record<string, string>>({});
  const [loadingPromptId, setLoadingPromptId] = useState<string | null>(null);
  const [planningKf, setPlanningKf] = useState(false);

  const [statusFilter, setStatusFilter] = useState<
    "all" | "ready" | "pending" | "failed" | "hero"
  >("all");
  const [collapsedScenes, setCollapsedScenes] = useState<Record<string, boolean>>({});
  const [selectedShotIds, setSelectedShotIds] = useState<Set<string>>(new Set());

  const [bulkShotType, setBulkShotType] = useState<ShotType | "">("");
  const [bulkCameraMove, setBulkCameraMove] = useState<CameraMove | "">("");
  const [bulkStatus, setBulkStatus] = useState<Shot["status"] | "">("");
  const [bulkMotionIntensity, setBulkMotionIntensity] = useState<string>("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);

  const [dailiesOpen, setDailiesOpen] = useState(false);
  const [dailiesShotId, setDailiesShotId] = useState<string | null>(null);

  const [inspectorShotId, setInspectorShotId] = useState<string | null>(null);
  const [inspectorLoading, setInspectorLoading] = useState(false);
  const [inspectorError, setInspectorError] = useState<string | null>(null);
  const [inspectorData, setInspectorData] = useState<InspectorPayload | null>(null);
  const [rerollBusyBeat, setRerollBusyBeat] = useState<number | null>(null);
  const [rerollSeed, setRerollSeed] = useState("");
  const [rerollLog, setRerollLog] = useState<string | null>(null);

  const [sceneFilter, setSceneFilter] = useState<string>("all");
  const [shotSearch, setShotSearch] = useState("");
  const [preview, setPreview] = useState<{ src: string; title: string; kind: "image" | "video" } | null>(null);
  const allScenes = bundle.scenes.filter((s) => s.episodeId === selectedEpisodeId);
  const allShots = bundle.shots.filter((s) => s.episodeId === selectedEpisodeId);
  const q = shotSearch.trim().toLowerCase();
  const shots = allShots.filter((sh) => {
    if (sceneFilter !== "all" && sh.sceneId !== sceneFilter) return false;
    if (!q) return true;
    const chars = sh.characterIds
      .map((cid) => bundle.characters.find((c) => c.id === cid)?.name || "")
      .join(" ");
    const hay = `shot ${sh.shotNumber} ${sh.actionPrompt} ${chars} ${sh.dialogue.map((d) => d.text).join(" ")}`.toLowerCase();
    return hay.includes(q);
  });
  const scenes = allScenes.filter((sc) => {
    if (sceneFilter !== "all" && sc.id !== sceneFilter) return false;
    if (!q) return true;
    return shots.some((sh) => sh.sceneId === sc.id);
  });
  const selectedEp = bundle.episodes.find((e) => e.id === selectedEpisodeId);

  const totalKeyframes = allShots.reduce(
    (sum, s) => sum + (s.keyframes?.length || 0),
    0
  );
  const partMin = Math.round(
    allShots.reduce((acc, s) => acc + (s.durationSec || 0), 0) / 60
  );
  const readyCount = allShots.filter((s) => s.status === "ready").length;
  const pendingCount = allShots.filter(
    (s) => s.status === "pending" || s.status === "storyboarded"
  ).length;
  const failedCount = allShots.filter((s) => s.status === "failed").length;
  const heroCount = allShots.filter((s) =>
    s.actionPrompt.includes("[HERO MOTION]")
  ).length;

  const filteredShots = useMemo(() => {
    if (statusFilter === "ready") return shots.filter((s) => s.status === "ready");
    if (statusFilter === "pending") {
      return shots.filter(
        (s) => s.status === "pending" || s.status === "storyboarded"
      );
    }
    if (statusFilter === "failed") return shots.filter((s) => s.status === "failed");
    if (statusFilter === "hero") {
      return shots.filter((s) => s.actionPrompt.includes("[HERO MOTION]"));
    }
    return shots;
  }, [shots, statusFilter]);

  const selectedIdsList = useMemo(
    () => Array.from(selectedShotIds).filter((id) => allShots.some((s) => s.id === id)),
    [selectedShotIds, allShots]
  );

  const allCollapsed =
    scenes.length > 0 && scenes.every((sc) => Boolean(collapsedScenes[sc.id]));

  const toggleCollapseAll = () => {
    if (allCollapsed) {
      setCollapsedScenes({});
    } else {
      const next: Record<string, boolean> = {};
      for (const sc of scenes) next[sc.id] = true;
      setCollapsedScenes(next);
    }
  };

  const toggleShotSelect = (shotId: string) => {
    setSelectedShotIds((prev) => {
      const next = new Set(prev);
      if (next.has(shotId)) next.delete(shotId);
      else next.add(shotId);
      return next;
    });
  };

  const toggleSceneSelect = (sceneShots: Shot[]) => {
    setSelectedShotIds((prev) => {
      const next = new Set(prev);
      const allSel = sceneShots.every((s) => next.has(s.id));
      for (const s of sceneShots) {
        if (allSel) next.delete(s.id);
        else next.add(s.id);
      }
      return next;
    });
  };

  const handleTogglePromptDna = async (shot: Shot) => {
    if (expandedPromptId === shot.id) {
      setExpandedPromptId(null);
      return;
    }
    setExpandedPromptId(shot.id);
    if (!shot.compiledPrompt && !loadedPrompts[shot.id]) {
      setLoadingPromptId(shot.id);
      try {
        const res = await fetch(
          `/api/projects/${bundle.project.id}/shots-inspector?shotId=${encodeURIComponent(shot.id)}`
        );
        const data = await res.json();
        if (res.ok && data?.shot?.compiledPrompt) {
          setLoadedPrompts((prev) => ({
            ...prev,
            [shot.id]: data.shot.compiledPrompt as string,
          }));
        }
      } finally {
        setLoadingPromptId(null);
      }
    }
  };

  const openShotInspector = async (shotId: string) => {
    setInspectorShotId(shotId);
    setInspectorLoading(true);
    setInspectorError(null);
    setInspectorData(null);
    setRerollLog(null);
    try {
      const res = await fetch(
        `/api/projects/${bundle.project.id}/shots-inspector?shotId=${encodeURIComponent(shotId)}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to load shot inspector");
      }
      setInspectorData({
        shot: data.shot as Shot,
        beats: (data.beats || []) as BeatInfo[],
        filmstripPath: (data.filmstripPath as string | null) || null,
      });
      if (data.shot?.compiledPrompt) {
        setLoadedPrompts((prev) => ({
          ...prev,
          [shotId]: data.shot.compiledPrompt as string,
        }));
      }
    } catch (err) {
      setInspectorError(
        err instanceof Error ? err.message : "Failed to load inspector"
      );
    } finally {
      setInspectorLoading(false);
    }
  };

  const handleRerollBeat = async (beatIndex: number) => {
    if (!inspectorData) return;
    setRerollBusyBeat(beatIndex);
    setInspectorError(null);
    setRerollLog(null);
    try {
      const seedVal = rerollSeed.trim() ? Number(rerollSeed.trim()) : undefined;
      const res = await fetch(`/api/projects/${bundle.project.id}/shots-inspector`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reroll_beat",
          shotId: inspectorData.shot.id,
          beatIndex,
          ...(seedVal !== undefined && !Number.isNaN(seedVal) ? { seed: seedVal } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const epNum = selectedEp?.episodeNumber ?? 6;
        const cliHint = data.noLocalWorker
          ? ` Run on your GPU host: node scripts/produce_episode_rtx3090.mjs --episode ${epNum} --reroll-beat ${inspectorData.shot.shotNumber}:${beatIndex}`
          : "";
        throw new Error((data.error || "Reroll beat failed") + cliHint);
      }
      setInspectorData({
        shot: (data.shot || inspectorData.shot) as Shot,
        beats: (data.beats || inspectorData.beats) as BeatInfo[],
        filmstripPath: (data.filmstripPath ?? inspectorData.filmstripPath) as
          | string
          | null,
      });
      if (data.log) setRerollLog(String(data.log));
      if (data.shot && onBundleUpdate) {
        onBundleUpdate({
          ...bundle,
          shots: bundle.shots.map((s) =>
            s.id === data.shot.id ? (data.shot as Shot) : s
          ),
        });
      }
    } catch (err) {
      setInspectorError(err instanceof Error ? err.message : "Beat reroll failed");
    } finally {
      setRerollBusyBeat(null);
    }
  };

  const handleBulkApply = async () => {
    if (selectedIdsList.length === 0) return;
    const patch: Record<string, unknown> = {};
    if (bulkShotType) patch.shotType = bulkShotType;
    if (bulkCameraMove) patch.cameraMove = bulkCameraMove;
    if (bulkStatus) patch.status = bulkStatus;
    if (bulkMotionIntensity) {
      patch.motionControl = { motionIntensity: Number(bulkMotionIntensity) };
    }
    if (Object.keys(patch).length === 0) {
      setBulkNotice("Choose at least one field to update.");
      return;
    }
    setBulkBusy(true);
    setBulkNotice(null);
    try {
      const res = await fetch(`/api/projects/${bundle.project.id}/shots-inspector`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk_patch",
          shotIds: selectedIdsList,
          patch,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Bulk update failed");
      if (Array.isArray(data.shots) && onBundleUpdate) {
        const updatedMap = new Map<string, Shot>(
          (data.shots as Shot[]).map((s) => [s.id, s])
        );
        onBundleUpdate({
          ...bundle,
          shots: bundle.shots.map((s) => updatedMap.get(s.id) || s),
        });
      }
      setBulkNotice(`Updated ${data.updatedCount || selectedIdsList.length} shots.`);
      setSelectedShotIds(new Set());
      setBulkShotType("");
      setBulkCameraMove("");
      setBulkStatus("");
      setBulkMotionIntensity("");
    } catch (err) {
      setBulkNotice(err instanceof Error ? err.message : "Bulk update failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const handlePlanKeyframes = async () => {
    setPlanningKf(true);
    try {
      const res = await fetch(
        `/api/projects/${bundle.project.id}/plan-keyframes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            episodeId: selectedEpisodeId,
            segmentSec: 8,
          }),
        }
      );
      const data = await res.json();
      if (res.ok && data.bundle && onBundleUpdate) {
        onBundleUpdate(data.bundle);
      }
    } finally {
      setPlanningKf(false);
    }
  };

  const getFallbackVisual = (shot: Shot): string | undefined => {
    if (shot.storyboardImagePath) return shot.storyboardImagePath;
    for (const cid of shot.characterIds) {
      const ch = bundle.characters.find((c) => c.id === cid);
      if (ch?.referenceImages?.front) return ch.referenceImages.front;
    }
    if (shot.locationId) {
      const loc = bundle.locations.find((l) => l.id === shot.locationId);
      if (loc?.referenceImage) return loc.referenceImage;
    }
    return undefined;
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="space-y-3 rounded-xl border border-[#E5E2DA] bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Camera className="h-4 w-4 text-[#C84B31]" />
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
            <span className="font-mono text-xs text-[#8A877E]">
              {scenes.length} scenes · {shots.length} shots · {readyCount} ready ·{" "}
              {totalKeyframes} keyframes · ~{partMin}m
            </span>
            <select
              aria-label="Filter by scene"
              value={sceneFilter}
              onChange={(e) => setSceneFilter(e.target.value)}
              className="max-w-[190px] truncate rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#161614]"
            >
              <option value="all">All Scenes ({allScenes.length})</option>
              {allScenes.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  Sc {sc.sceneNumber}: {sc.heading}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#8A877E]" />
              <input
                type="search"
                aria-label="Filter storyboard shots"
                value={shotSearch}
                onChange={(e) => setShotSearch(e.target.value)}
                placeholder="Search shots..."
                className="w-36 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] py-1 pl-7 pr-2 text-xs text-[#161614] placeholder:text-[#8A877E] focus:border-[#161614] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setDailiesShotId(null);
                setDailiesOpen(true);
              }}
              disabled={allShots.length === 0}
              className="flex items-center gap-1.5 rounded-md border border-[#C84B31] bg-[#FDF2F0] px-3 py-1.5 text-xs font-semibold text-[#C84B31] hover:bg-[#C84B31] hover:text-white disabled:opacity-40"
              title="Open keyboard-driven Theater Screening & QC Dailies (Space/J/L/A/R)"
            >
              <Play className="h-3.5 w-3.5" />
              Screen Dailies
            </button>
            <button
              onClick={toggleCollapseAll}
              disabled={scenes.length === 0}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614] disabled:opacity-40"
            >
              {allCollapsed ? "Expand All" : "Collapse All"}
            </button>
            <button
              onClick={handlePlanKeyframes}
              disabled={!selectedEpisodeId || planningKf || Boolean(busy)}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
              title="Plan Start -> Mid -> End 8s video keyframes for every scene"
            >
              {planningKf ? "Planning..." : "Plan End-to-End Keyframes"}
            </button>
            <button
              onClick={() =>
                onRunPipeline("generate_storyboard", {
                  episodeId: selectedEpisodeId,
                })
              }
              disabled={!selectedEpisodeId || Boolean(busy)}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
            >
              {busy === "generate_storyboard"
                ? "Storyboarding..."
                : "Rebuild Storyboard"}
            </button>

            {onNavigateStage && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateStage("motion_guide")}
                  className="hidden sm:inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
                  title="Open C++ 3D Motion Guide Backend Workflow"
                >
                  <Box className="h-3.5 w-3.5 text-[#C84B31]" /> C++ 3D
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateStage("showdown")}
                  className="hidden sm:inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
                  title="Compare renders in Showdown Lab"
                >
                  <Trophy className="h-3.5 w-3.5 text-[#C84B31]" /> Showdown
                </button>
              </>
            )}
            <button
              onClick={() =>
                onOpenProduction
                  ? onOpenProduction()
                  : onRunPipeline("produce_episode", { episodeId: selectedEpisodeId })
              }
              disabled={allShots.length === 0 || Boolean(busy)}
              className="flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
            >
              <Clapperboard className="h-3.5 w-3.5" />
              Open in Production
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Status Filter Pills & Selection Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0EEE8] pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["all", `All (${shots.length})`],
                ["ready", `Ready (${readyCount})`],
                ["pending", `Pending (${pendingCount})`],
                ["failed", `Failed (${failedCount})`],
                ["hero", `Hero Motion (${heroCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setStatusFilter(key)}
                className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                  statusFilter === key
                    ? "border-[#161614] bg-[#161614] text-white"
                    : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55] hover:text-[#161614]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            {bulkNotice && (
              <span className="rounded bg-[#FAF9F6] px-2 py-0.5 font-medium text-[#C84B31]">
                {bulkNotice}
              </span>
            )}
            <button
              onClick={() =>
                setSelectedShotIds(new Set(filteredShots.map((s) => s.id)))
              }
              disabled={filteredShots.length === 0}
              className="text-[#5E5C55] hover:text-[#161614] disabled:opacity-40"
            >
              Select All ({filteredShots.length})
            </button>
            {selectedIdsList.length > 0 && (
              <button
                onClick={() => setSelectedShotIds(new Set())}
                className="text-[#C84B31] hover:underline"
              >
                Clear ({selectedIdsList.length})
              </button>
            )}
          </div>
        </div>
      </div>

      {scenes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DAD6CC] bg-white/50 p-14 text-center text-xs text-[#8A877E]">
          No storyboard yet for this episode. Click &ldquo;Rebuild Storyboard&rdquo; above.
        </div>
      ) : filteredShots.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DAD6CC] bg-white/50 p-10 text-center text-xs text-[#8A877E]">
          No shots match the current filter ({statusFilter}).{" "}
          <button
            onClick={() => setStatusFilter("all")}
            className="font-semibold text-[#C84B31] underline"
          >
            Show all shots
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {scenes.map((scene) => {
            const sceneShots = filteredShots.filter((sh) => sh.sceneId === scene.id);
            if (sceneShots.length === 0) return null;
            const isCollapsed = Boolean(collapsedScenes[scene.id]);
            const allSceneSelected =
              sceneShots.length > 0 &&
              sceneShots.every((sh) => selectedShotIds.has(sh.id));

            return (
              <div
                key={scene.id}
                style={{ contentVisibility: "auto", containIntrinsicSize: "480px" }}
                className="space-y-4 rounded-xl border border-[#E5E2DA] bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EEE8] pb-3">
                  <div className="flex items-start gap-2">
                    <button
                      onClick={() =>
                        setCollapsedScenes((prev) => ({
                          ...prev,
                          [scene.id]: !prev[scene.id],
                        }))
                      }
                      className="mt-0.5 rounded border border-[#E5E2DA] bg-[#FAF9F6] p-1 text-[#5E5C55] hover:border-[#161614]"
                      title={isCollapsed ? "Expand scene" : "Collapse scene"}
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <div>
                      <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#C84B31]">
                        <span>
                          SCENE {scene.sceneNumber} · {scene.heading}
                        </span>
                        <span className="rounded bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] text-[#5E5C55]">
                          {sceneShots.length} shots
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#5E5C55]">{scene.summary}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-right text-[11px] text-[#8A877E]">
                    <button
                      onClick={() => toggleSceneSelect(sceneShots)}
                      className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition ${
                        allSceneSelected
                          ? "border-[#C84B31] bg-[#FDF2F0] text-[#C84B31]"
                          : "border-[#E5E2DA] bg-[#FAF9F6] text-[#5E5C55] hover:text-[#161614]"
                      }`}
                    >
                      {allSceneSelected ? (
                        <CheckSquare className="h-3 w-3" />
                      ) : (
                        <Square className="h-3 w-3" />
                      )}
                      Select Scene
                    </button>
                    <div>
                      <div>Mood: {scene.mood}</div>
                      <div>Score: {scene.musicCue}</div>
                    </div>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="grid gap-4 md:grid-cols-2">
                    {sceneShots.map((shot) => {
                      const isSelected = selectedShotIds.has(shot.id);
                      return (
                        <div
                          key={shot.id}
                          className={`flex flex-col overflow-hidden rounded-lg border transition ${
                            isSelected
                              ? "border-[#C84B31] bg-[#FDF8F6] ring-1 ring-[#C84B31]"
                              : "border-[#E5E2DA] bg-[#FAF9F6]"
                          }`}
                        >
                          <div className="relative aspect-video bg-[#161614]">
                            {shot.videoPath || shot.proxyPath ? (
                              <video
                                src={mediaUrl(shot.proxyPath || shot.videoPath!)}
                                poster={getFallbackVisual(shot) ? mediaUrl(getFallbackVisual(shot)!) : undefined}
                                controls
                                preload="none"
                                className="h-full w-full object-contain"
                              />
                            ) : getFallbackVisual(shot) ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={mediaUrl(getFallbackVisual(shot)!)}
                                alt={`Shot ${shot.shotNumber}`}
                                className="h-full w-full object-cover"
                              />
                            ) : null}
                            <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
                              <span className="rounded bg-black/75 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                                SHOT {shot.shotNumber} · {shot.durationSec}s
                              </span>
                              <span
                                className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                  shot.status === "ready"
                                    ? "bg-emerald-600/90 text-white"
                                    : shot.status === "failed"
                                    ? "bg-red-600/90 text-white"
                                    : "bg-black/65 text-white/85"
                                }`}
                              >
                                {shot.status}
                              </span>
                              {shot.actionPrompt.includes("[HERO MOTION]") && (
                                <span className="rounded bg-[#C84B31] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                                  HERO MOTION
                                </span>
                              )}
                            </div>

                            <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                              {(shot.videoPath || shot.proxyPath || getFallbackVisual(shot)) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreview({
                                      src:
                                        mediaUrl(
                                          shot.proxyPath || shot.videoPath || getFallbackVisual(shot)!
                                        ) || "",
                                      title: `Scene ${scene.sceneNumber} · Shot ${shot.shotNumber}`,
                                      kind: shot.videoPath || shot.proxyPath ? "video" : "image",
                                    })
                                  }
                                  aria-label={`Expand Shot ${shot.shotNumber}`}
                                  className="rounded bg-black/75 p-1 text-white hover:bg-[#C84B31]"
                                >
                                  <Maximize2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setDailiesShotId(shot.id);
                                  setDailiesOpen(true);
                                }}
                                className="flex items-center gap-1 rounded bg-black/75 px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#C84B31]"
                                title="Screen in Director Dailies Theater"
                              >
                                <Play className="h-2.5 w-2.5" />
                                Dailies
                              </button>
                              <button
                                onClick={() => toggleShotSelect(shot.id)}
                                className={`rounded p-1 transition ${
                                  isSelected
                                    ? "bg-[#C84B31] text-white"
                                    : "bg-black/75 text-white/85 hover:bg-black"
                                }`}
                                title={isSelected ? "Deselect shot" : "Select shot for bulk edit"}
                              >
                                {isSelected ? (
                                  <CheckSquare className="h-3.5 w-3.5" />
                                ) : (
                                  <Square className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                      <div className="flex flex-1 flex-col space-y-3 p-4">
                        <div className="grid grid-cols-3 gap-2">
                          <select
                            value={shot.shotType}
                            onChange={(e) =>
                              onPatchShot({
                                ...shot,
                                shotType: e.target.value as ShotType,
                              })
                            }
                            className="rounded border border-[#DDD9CE] bg-white px-2 py-1 text-[11px] text-[#161614]"
                          >
                            {SHOT_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                          <select
                            value={shot.cameraMove}
                            onChange={(e) =>
                              onPatchShot({
                                ...shot,
                                cameraMove: e.target.value as CameraMove,
                              })
                            }
                            className="rounded border border-[#DDD9CE] bg-white px-2 py-1 text-[11px] text-[#161614]"
                          >
                            {CAMERA_MOVES.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={2}
                            max={90}
                            step={0.5}
                            value={shot.durationSec}
                            onChange={(e) =>
                              onPatchShot({
                                ...shot,
                                durationSec: Number(e.target.value) || 4,
                              })
                            }
                            className="rounded border border-[#DDD9CE] bg-white px-2 py-1 font-mono text-[11px] text-[#161614]"
                          />
                        </div>

                        {/* Video API Motion Control Choreography */}
                        {(() => {
                          const mc = getShotMotionControl(shot);
                          const updateMc = (patch: Partial<MotionControlConfig>) =>
                            onPatchShot({
                              ...shot,
                              motionControl: { ...mc, ...patch },
                            });
                          return (
                            <div className="space-y-1.5 rounded-md border border-[#E5E2DA] bg-white p-2.5">
                              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                                <span>Motion Control (Video API)</span>
                                <span className="font-mono text-[#C84B31]">
                                  {mc.lensFocalMm}mm · {mc.fps}fps · Intensity {mc.motionIntensity}/10
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                <select
                                  value={mc.cameraPath}
                                  onChange={(e) =>
                                    updateMc({
                                      cameraPath: e.target
                                        .value as MotionControlConfig["cameraPath"],
                                    })
                                  }
                                  className="rounded border border-[#DDD9CE] bg-[#FAF9F6] px-1.5 py-1 text-[10px] text-[#161614]"
                                  title="Camera Motion Path"
                                >
                                  {CAMERA_PATHS.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={mc.subjectAction}
                                  onChange={(e) =>
                                    updateMc({
                                      subjectAction: e.target
                                        .value as MotionControlConfig["subjectAction"],
                                    })
                                  }
                                  className="rounded border border-[#DDD9CE] bg-[#FAF9F6] px-1.5 py-1 text-[10px] text-[#161614]"
                                  title="Subject / Actor Action"
                                >
                                  {SUBJECT_ACTIONS.map((a) => (
                                    <option key={a} value={a}>
                                      {a}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10px] text-[#5E5C55]">
                                <label className="flex items-center gap-1">
                                  Motion
                                  <input
                                    type="range"
                                    min={1}
                                    max={10}
                                    value={mc.motionIntensity}
                                    onChange={(e) =>
                                      updateMc({
                                        motionIntensity: Number(e.target.value),
                                      })
                                    }
                                    className="w-16 accent-[#C84B31]"
                                  />
                                </label>
                                <select
                                  value={mc.lensFocalMm}
                                  onChange={(e) =>
                                    updateMc({
                                      lensFocalMm: Number(
                                        e.target.value
                                      ) as MotionControlConfig["lensFocalMm"],
                                    })
                                  }
                                  className="rounded border border-[#DDD9CE] bg-[#FAF9F6] px-1 py-0.5 font-mono text-[10px]"
                                >
                                  {[24, 35, 50, 85, 135].map((mm) => (
                                    <option key={mm} value={mm}>
                                      {mm}mm
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={mc.lipSyncMode}
                                  onChange={(e) =>
                                    updateMc({
                                      lipSyncMode: e.target
                                        .value as MotionControlConfig["lipSyncMode"],
                                    })
                                  }
                                  className="rounded border border-[#DDD9CE] bg-[#FAF9F6] px-1 py-0.5 text-[10px]"
                                >
                                  <option value="dialogue">Lip-Sync Dialogue</option>
                                  <option value="narrator_offscreen">Offscreen VO</option>
                                  <option value="auto">Auto Sync</option>
                                </select>
                                <label
                                  className="flex items-center gap-1"
                                  title="Extra visual hold seconds after narration/dialogue ends (0.5s tight to voice, or +2-5s to watch actors perform)"
                                >
                                  +Hold
                                  <input
                                    type="number"
                                    min={0}
                                    max={10}
                                    step={0.5}
                                    value={mc.actionPadSec ?? 0.5}
                                    onChange={(e) =>
                                      updateMc({
                                        actionPadSec: Number(e.target.value) || 0,
                                      })
                                    }
                                    className="w-11 rounded border border-[#DDD9CE] bg-[#FAF9F6] px-1 py-0.5 font-mono text-[10px]"
                                  />
                                  s
                                </label>
                                <label className="flex cursor-pointer items-center gap-1">
                                  <input
                                    type="checkbox"
                                    checked={mc.seedLock}
                                    onChange={(e) =>
                                      updateMc({ seedLock: e.target.checked })
                                    }
                                    className="accent-[#161614]"
                                  />
                                  Seed Lock
                                </label>
                              </div>
                            </div>
                          );
                        })()}

                        <textarea
                          rows={2}
                          defaultValue={shot.actionPrompt}
                          onBlur={(e) => {
                            if (e.target.value !== shot.actionPrompt) {
                              onPatchShot({ ...shot, actionPrompt: e.target.value });
                            }
                          }}
                          className="w-full rounded border border-[#E5E2DA] bg-white p-2 text-xs text-[#161614] focus:border-[#161614] focus:outline-none"
                        />

                        {shot.characterIds.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {shot.characterIds.map((cid) => {
                              const ch = bundle.characters.find((c) => c.id === cid);
                              if (!ch) return null;
                              return (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => onSelectCharacter?.(ch.id)}
                                  className="flex items-center gap-1 rounded-full border border-[#E5E2DA] bg-white px-2 py-0.5 text-[11px] font-medium text-[#161614] hover:border-[#C84B31] hover:text-[#C84B31]"
                                >
                                  {ch.name}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* End-to-End Scene Keyframes (8s Video API Chaining) */}
                        {shot.keyframes && shot.keyframes.length > 0 && (
                          <div className="space-y-1.5 rounded-md border border-[#E5E2DA] bg-white p-2.5">
                            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                              <span>
                                Scene Keyframes ({shot.keyframes.length} frames · 8s chain)
                              </span>
                              <span className="font-mono text-[#8A877E]">
                                Start → Mid → End
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                              {shot.keyframes.map((kf) => (
                                <div
                                  key={kf.id}
                                  className="rounded border border-[#ECE9E2] bg-[#FAF9F6] p-1.5"
                                >
                                  <div className="flex items-center justify-between font-mono text-[9px] font-semibold uppercase">
                                    <span className="text-[#C84B31]">
                                      KF {kf.index} · {kf.role}
                                    </span>
                                    <span className="text-[#8A877E]">
                                      {kf.timeSec}s
                                    </span>
                                  </div>
                                  {kf.imagePath && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={mediaUrl(kf.imagePath)}
                                      alt={`KF ${kf.index}`}
                                      className="mt-1 aspect-video w-full rounded object-cover"
                                    />
                                  )}
                                  <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#5E5C55]">
                                    {kf.prompt}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {shot.dialogue.length > 0 && (
                          <div className="space-y-1 rounded border border-[#ECE9E2] bg-white p-2.5 text-xs">
                            {shot.dialogue.map((d) => (
                              <div key={d.id}>
                                <span className="font-semibold text-[#161614]">
                                  {d.characterName}:
                                </span>{" "}
                                <span className="text-[#5E5C55]">
                                  &ldquo;{d.text}&rdquo;
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            onClick={() => handleTogglePromptDna(shot)}
                            className="flex items-center gap-1 text-[11px] text-[#8A877E] hover:text-[#161614]"
                          >
                            <Code2 className="h-3.5 w-3.5" />
                            {expandedPromptId === shot.id
                              ? "Hide Compiled Prompt DNA"
                              : "Inspect Compiled Prompt DNA"}
                          </button>

                          <button
                            onClick={() => openShotInspector(shot.id)}
                            className="flex items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#C84B31] hover:text-[#C84B31]"
                          >
                            <Film className="h-3 w-3" />
                            Beats &amp; Filmstrip
                          </button>
                        </div>

                        {expandedPromptId === shot.id && (
                          <pre className="max-h-36 overflow-auto whitespace-pre-wrap rounded border border-[#E5E2DA] bg-white p-2.5 font-mono text-[10px] text-[#5E5C55]">
                            {shot.compiledPrompt ||
                              loadedPrompts[shot.id] ||
                              (loadingPromptId === shot.id
                                ? "Loading compiled prompt DNA..."
                                : "No compiled prompt saved for this shot.")}
                          </pre>
                        )}
                      </div>
                    </div>
                  );
                })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <MediaPreviewModal
        open={Boolean(preview)}
        src={preview?.src}
        title={preview?.title}
        kind={preview?.kind}
        onClose={() => setPreview(null)}
      />

      {/* Floating Bulk Action Bar */}
      {selectedIdsList.length > 0 && (
        <div className="fixed bottom-5 left-1/2 z-40 flex w-[94%] max-w-4xl -translate-x-1/2 flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#2D2C28] bg-[#161614]/95 px-4 py-3 text-white shadow-2xl backdrop-blur">
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded bg-[#C84B31] px-2 py-0.5 font-mono text-[11px] font-bold">
              {selectedIdsList.length} selected
            </span>
            <button
              onClick={() => setSelectedShotIds(new Set())}
              className="text-[11px] text-white/70 underline hover:text-white"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkShotType}
              onChange={(e) => setBulkShotType(e.target.value as ShotType | "")}
              className="rounded border border-white/20 bg-white/10 px-2 py-1 text-[11px] text-white"
            >
              <option value="" className="text-black">
                Shot Type (unchanged)
              </option>
              {SHOT_TYPES.map((t) => (
                <option key={t} value={t} className="text-black">
                  {t}
                </option>
              ))}
            </select>

            <select
              value={bulkCameraMove}
              onChange={(e) => setBulkCameraMove(e.target.value as CameraMove | "")}
              className="rounded border border-white/20 bg-white/10 px-2 py-1 text-[11px] text-white"
            >
              <option value="" className="text-black">
                Camera Move (unchanged)
              </option>
              {CAMERA_MOVES.map((m) => (
                <option key={m} value={m} className="text-black">
                  {m}
                </option>
              ))}
            </select>

            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as Shot["status"] | "")}
              className="rounded border border-white/20 bg-white/10 px-2 py-1 text-[11px] text-white"
            >
              <option value="" className="text-black">
                Status (unchanged)
              </option>
              <option value="pending" className="text-black">
                pending
              </option>
              <option value="storyboarded" className="text-black">
                storyboarded
              </option>
              <option value="ready" className="text-black">
                ready
              </option>
              <option value="failed" className="text-black">
                failed
              </option>
            </select>

            <select
              value={bulkMotionIntensity}
              onChange={(e) => setBulkMotionIntensity(e.target.value)}
              className="rounded border border-white/20 bg-white/10 px-2 py-1 text-[11px] text-white"
            >
              <option value="" className="text-black">
                Motion Intensity
              </option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                <option key={v} value={String(v)} className="text-black">
                  Intensity {v}/10
                </option>
              ))}
            </select>

            <button
              onClick={handleBulkApply}
              disabled={bulkBusy}
              className="flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B23E26] disabled:opacity-50"
            >
              {bulkBusy && <Loader2 className="h-3 w-3 animate-spin" />}
              Apply Bulk Patch
            </button>
          </div>
        </div>
      )}

      {/* Shot Beats & 4-Frame Filmstrip Inspector Drawer */}
      {inspectorShotId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-xl flex-col border-l border-[#E5E2DA] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DA] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Film className="h-4 w-4 text-[#C84B31]" />
                <h3 className="text-sm font-semibold text-[#161614]">
                  Shot {inspectorData?.shot.shotNumber ?? "..."} · Beats &amp; 4-Frame Filmstrip
                </h3>
              </div>
              <button
                onClick={() => setInspectorShotId(null)}
                className="rounded border border-[#E5E2DA] p-1 text-[#5E5C55] hover:text-[#161614]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {inspectorLoading && (
                <div className="flex items-center gap-2 text-[#5E5C55]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
                  Scanning micro-beats &amp; generating 2x2 filmstrip...
                </div>
              )}

              {inspectorError && (
                <div className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] p-3 text-[#9E2A1C]">
                  {inspectorError}
                </div>
              )}

              {inspectorData && (
                <>
                  {(inspectorData.shot.proxyPath || inspectorData.shot.videoPath) && (
                    <video
                      src={mediaUrl(
                        inspectorData.shot.proxyPath || inspectorData.shot.videoPath!
                      )}
                      controls
                      preload="metadata"
                      className="aspect-video w-full rounded-lg bg-black"
                    />
                  )}

                  {inspectorData.filmstripPath && (
                    <div className="space-y-1.5">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                        4-Frame QA Filmstrip (2x2 Contact Sheet)
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={mediaUrl(inspectorData.filmstripPath)}
                        alt="Shot 2x2 Filmstrip"
                        className="w-full rounded-lg border border-[#E5E2DA]"
                      />
                    </div>
                  )}

                  <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#161614]">
                        Surgical Micro-Beat Reroll ({inspectorData.beats.length} cached beats)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-[#5E5C55]">Seed:</span>
                        <input
                          type="number"
                          value={rerollSeed}
                          onChange={(e) => setRerollSeed(e.target.value)}
                          placeholder="auto"
                          className="w-24 rounded border border-[#E5E2DA] bg-white px-2 py-0.5 font-mono text-[11px]"
                        />
                      </div>
                    </div>

                    {inspectorData.beats.length === 0 ? (
                      <p className="mt-2 text-[11px] text-[#8A877E]">
                        No individual cached beat files found under <code>videos/beats/</code> yet for this shot.
                      </p>
                    ) : (
                      <div className="mt-2.5 space-y-2">
                        {inspectorData.beats.map((b) => (
                          <div
                            key={b.filename}
                            className="flex items-center justify-between rounded border border-[#E5E2DA] bg-white px-3 py-2"
                          >
                            <div>
                              <div className="font-mono font-semibold text-[#161614]">
                                Beat {b.index} · {b.filename}
                              </div>
                              <div className="text-[10px] text-[#8A877E]">
                                {b.sizeKb} KB · {new Date(b.updatedAt).toLocaleString()}
                              </div>
                            </div>
                            <button
                              onClick={() => handleRerollBeat(b.index)}
                              disabled={rerollBusyBeat !== null}
                              className="flex items-center gap-1 rounded-md bg-[#161614] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#C84B31] disabled:opacity-40"
                            >
                              {rerollBusyBeat === b.index ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Dices className="h-3 w-3" />
                              )}
                              Reroll Beat
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {rerollLog && (
                    <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded border border-[#E5E2DA] bg-[#161614] p-2.5 font-mono text-[10px] text-emerald-300">
                      {rerollLog}
                    </pre>
                  )}

                  {inspectorData.shot.compiledPrompt && (
                    <div className="space-y-1">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                        Compiled Prompt DNA
                      </div>
                      <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded border border-[#E5E2DA] bg-[#FAF9F6] p-2.5 font-mono text-[10px] text-[#5E5C55]">
                        {inspectorData.shot.compiledPrompt}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <DirectorDailiesModal
        open={dailiesOpen}
        onClose={() => setDailiesOpen(false)}
        projectId={bundle.project.id}
        episodeId={selectedEp?.id || ""}
        episodeTitle={
          selectedEp ? `Part ${selectedEp.episodeNumber}: ${selectedEp.title}` : "Episode Dailies"
        }
        scenes={allScenes}
        shots={allShots}
        initialShotId={dailiesShotId}
        onPatchShot={onPatchShot}
        onOpenShotInspector={(shotId) => {
          setDailiesOpen(false);
          openShotInspector(shotId);
        }}
      />
    </div>
  );
}
