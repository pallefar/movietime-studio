"use client";

import { useState } from "react";
import { ArrowRight, Box, Camera, Clapperboard, Code2, Maximize2, Search, Trophy } from "lucide-react";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import type {
  CameraMove,
  MotionControlConfig,
  ProjectBundle,
  Shot,
  ShotType,
  StudioStage,
} from "@/lib/types";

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
  const [planningKf, setPlanningKf] = useState(false);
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
  const totalKeyframes = allShots.reduce(
    (sum, s) => sum + (s.keyframes?.length || 0),
    0
  );
  const partMin = Math.round(
    allShots.reduce((acc, s) => acc + (s.durationSec || 0), 0) / 60
  );
  const readyCount = allShots.filter((s) => s.status === "ready").length;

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
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E2DA] bg-white px-5 py-3.5">
        <div className="flex items-center gap-3">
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
            {scenes.length} scenes · {shots.length} shots · {totalKeyframes} keyframes · ~{partMin}m ({readyCount} ready)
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

        <div className="flex items-center gap-2">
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
            disabled={shots.length === 0 || Boolean(busy)}
            className="flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
          >
            <Clapperboard className="h-3.5 w-3.5" />
            Open in Production
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {scenes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DAD6CC] bg-white/50 p-14 text-center text-xs text-[#8A877E]">
          No storyboard yet for this episode. Click &ldquo;Rebuild Storyboard&rdquo; above.
        </div>
      ) : (
        <div className="space-y-6">
          {scenes.map((scene) => {
            const sceneShots = shots.filter((sh) => sh.sceneId === scene.id);
            return (
              <div
                key={scene.id}
                className="space-y-4 rounded-xl border border-[#E5E2DA] bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EEE8] pb-3">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#C84B31]">
                      SCENE {scene.sceneNumber} · {scene.heading}
                    </div>
                    <p className="mt-0.5 text-xs text-[#5E5C55]">{scene.summary}</p>
                  </div>
                  <div className="text-right text-[11px] text-[#8A877E]">
                    <div>Mood: {scene.mood}</div>
                    <div>Score: {scene.musicCue}</div>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {sceneShots.map((shot) => (
                    <div
                      key={shot.id}
                      className="flex flex-col overflow-hidden rounded-lg border border-[#E5E2DA] bg-[#FAF9F6]"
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
                          {shot.actionPrompt.includes("[HERO MOTION]") && (
                            <span className="rounded bg-[#C84B31] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                              HERO MOTION
                            </span>
                          )}
                        </div>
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
                            className="absolute right-2.5 top-2.5 rounded bg-black/75 p-1.5 text-white hover:bg-[#C84B31]"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                          </button>
                        )}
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

                        <button
                          onClick={() =>
                            setExpandedPromptId(
                              expandedPromptId === shot.id ? null : shot.id
                            )
                          }
                          className="flex items-center gap-1 text-[11px] text-[#8A877E] hover:text-[#161614]"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          {expandedPromptId === shot.id
                            ? "Hide Compiled Prompt DNA"
                            : "Inspect Compiled Prompt DNA"}
                        </button>

                        {expandedPromptId === shot.id && (
                          <pre className="max-h-36 overflow-auto whitespace-pre-wrap rounded border border-[#E5E2DA] bg-white p-2.5 font-mono text-[10px] text-[#5E5C55]">
                            {shot.compiledPrompt}
                          </pre>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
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
    </div>
  );
}
