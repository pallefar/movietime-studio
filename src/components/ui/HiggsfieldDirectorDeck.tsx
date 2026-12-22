"use client";

import { useEffect, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Cpu,
  Film,
  Layers,
  Loader2,
  ShieldCheck,
  Sparkles,
  Video,
  Zap,
} from "lucide-react";
import {
  HIGGSFIELD_CAMERA_PRESETS,
  LOCAL_MODEL_BENCHMARKS,
  PRODUCTION_PROFILES,
  compileCinemaShotPrompt,
} from "@/lib/cinema-presets";
import type { ProjectBundle } from "@/lib/types";

interface FleetWorkerSummary {
  workerId: string;
  workerName: string;
  backend: string;
  version: string;
  busy: boolean;
  lastSeenAt: string;
  vramTotalMb?: number;
  ramTotalGb?: number;
  activeLabel?: string | null;
}

interface EpisodeDryRunPlan {
  target: string;
  profileName: string;
  totalBeats: number;
  estimatedHours: number;
  cloudCostSavedUsd: number;
  tiers: {
    tier1HeroH3: { beats: number; keyframeModel: string; videoModel: string };
    tier2NarrativeDualGpu: { beats: number; keyframeModel: string; videoModel: string };
    tier3Native1080p25D: { beats: number; keyframeModel: string; videoModel: string };
  };
}

export function HiggsfieldDirectorDeck({
  bundle,
  selectedEpisodeId,
}: {
  bundle: ProjectBundle;
  selectedEpisodeId: string;
}) {
  const [quickPath, setQuickPath] = useState<"shot" | "episode" | "explainer">("shot");
  const [cameraId, setCameraId] = useState<string>("slow_push_in");
  const [focalMm, setFocalMm] = useState<number>(50);
  const [intensity, setIntensity] = useState<number>(4);
  const [profileId, setProfileId] = useState<string>("cinema_hybrid");
  const [selectedCast, setSelectedCast] = useState<string[]>([]);
  const [eraGuard, setEraGuard] = useState<boolean>(true);
  const [voiceMode, setVoiceMode] = useState<"multi_cast" | "chronicler_solo">("multi_cast");
  const [scorePreset, setScorePreset] = useState<"auto" | "valinor_harp" | "battle_wind" | "rain_hearth">("auto");
  const [promptInput, setPromptInput] = useState<string>(
    "Túrin stands before the stone bridge of Nargothrond as Glaurung coils through orange mist"
  );
  const [epNum, setEpNum] = useState<number>(() => {
    const cur = bundle.episodes.find((e) => e.id === selectedEpisodeId);
    return cur?.episodeNumber || 7;
  });
  const [workers, setWorkers] = useState<FleetWorkerSummary[]>([]);
  const [planPreview, setPlanPreview] = useState<EpisodeDryRunPlan | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/projects/${bundle.project.id}/produce-unified`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.workers) setWorkers(d.workers);
      })
      .catch(() => null);
  }, [bundle.project.id]);

  const activePreset =
    HIGGSFIELD_CAMERA_PRESETS.find((p) => p.id === cameraId) || HIGGSFIELD_CAMERA_PRESETS[0];

  const compiledPrompt = compileCinemaShotPrompt({
    subject: promptInput,
    cameraPresetId: cameraId,
    focalMm,
    intensity,
    characterDna: selectedCast.join(", "),
    eraGuardrail: eraGuard,
  });

  const handleSelectCamera = (id: string) => {
    const p = HIGGSFIELD_CAMERA_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setCameraId(p.id);
    setFocalMm(p.focalMm);
    setIntensity(p.intensity);
  };

  const handleAutoMatchGpus = () => {
    const hasCuda = workers.some((w) => w.backend === "nvidia_cuda");
    const hasMac = workers.some((w) => w.backend === "apple_mlx_mps");
    const chosen = hasCuda && hasMac ? "cinema_hybrid" : hasMac ? "mlx_native" : "cinema_hybrid";
    setProfileId(chosen);
    setStatusNote(
      `Auto-matched hardware profile (${chosen}) for your active GPU fleet (${workers.length || 2} node pool).`
    );
  };

  const handlePlanOrDispatch = async (mode: "shot_preview" | "episode_plan" | "episode_batch" | "enable_dual_gpu", jobType?: "image" | "video") => {
    setBusyAction(mode + (jobType || ""));
    setStatusNote(null);
    try {
      const res = await fetch(`/api/projects/${bundle.project.id}/produce-unified`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          prompt: promptInput,
          cameraPreset: cameraId,
          focalMm,
          motionIntensity: intensity,
          profile: profileId,
          jobType,
          episodeNumber: epNum,
          characterNames: selectedCast,
          voiceMode,
          scorePreset,
          eraGuardrail: eraGuard,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) throw new Error(data.error || "Director request failed");
      if (mode === "episode_plan") {
        setPlanPreview(data as EpisodeDryRunPlan);
        setStatusNote(
          `Planned Part ${epNum}: ${data.totalBeats} beats · Est. ${data.estimatedHours} hrs · Saves $${data.cloudCostSavedUsd} vs Cloud APIs`
        );
      } else if (mode === "enable_dual_gpu") {
        setStatusNote(`Dual-GPU Co-Render activated (${data.updated || 0} queued LTX beats shared with Apple MLX).`);
      } else if (data.offlinePreviewOnly) {
        setStatusNote(`Compiled Director Prompt ready (connect WORKER_API_TOKEN to auto-dispatch to your GPU fleet).`);
      } else if (mode === "shot_preview") {
        setStatusNote(
          `Dispatched Hero Shot (${data.jobId?.slice(0, 8)}) to ${data.targetBackend} (~${data.estimatedSec}s, $0 Local).`
        );
      } else {
        setStatusNote(
          `Queued ${(data.queuedJobIds || []).length} Tiered Opener Beats for ${data.episodeTitle} ($0 Local, Saves $${data.cloudCostSavedUsd}).`
        );
      }
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyAction(null);
    }
  };

  const safeZone =
    intensity <= 5
      ? { label: "Optimal Stability (Zero Morphing)", tone: "bg-emerald-50 text-emerald-800 border-emerald-200" }
      : intensity <= 7
      ? { label: "Hero Kinetic (Use <=3.8s Beat)", tone: "bg-amber-50 text-amber-800 border-amber-200" }
      : { label: "High Action (Clamp <=3.2s Beat)", tone: "bg-rose-50 text-rose-800 border-rose-200" };

  return (
    <div className="rounded-xl border border-[#DED8CC] bg-[#FAF9F5] p-5 shadow-xs space-y-5">
      {/* Header + 3-Path Customer QuickStart + Auto-Match GPUs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E3D9] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#161614] px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#F4D38B] uppercase">
              <Camera className="h-3 w-3" /> Higgsfield × Cinema Director
            </span>
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-mono text-[10px] text-emerald-800">
              $0 Local Models · Auto-Audio Mix
            </span>
          </div>
          <h2 className="mt-1.5 font-editorial text-lg text-[#161614]">
            Direct Camera Physics, Continuity Cast &amp; Dual-GPU Tiered Production
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E5E2DA] bg-[#EFECE6] p-0.5 text-xs">
            {(
              [
                ["shot", "1. Hero Shot (35s)"],
                ["episode", "2. Book Episode (Parts V-IX)"],
                ["explainer", "3. Explainer Doc"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setQuickPath(k);
                  if (k === "explainer") setProfileId("flux_h3_master");
                }}
                className={`rounded-md px-3 py-1.5 font-medium transition ${
                  quickPath === k ? "bg-white text-[#161614] shadow-xs" : "text-[#5E5C55] hover:text-[#161614]"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleAutoMatchGpus}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4CFC3] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
          >
            <Cpu className="h-3.5 w-3.5 text-[#C84B31]" /> Auto-Match My GPUs
          </button>
          <button
            type="button"
            onClick={() => handlePlanOrDispatch("enable_dual_gpu")}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#161614] px-3 py-1.5 text-xs font-semibold text-[#F4D38B] hover:bg-[#2A2823]"
          >
            <Zap className="h-3.5 w-3.5" /> Enable Dual-GPU Co-Render
          </button>
        </div>
      </div>

      {/* Live Multi-GPU Fleet Strip */}
      {workers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E5E2DA] bg-white px-3.5 py-2 text-xs">
          <span className="font-mono text-[10px] font-semibold uppercase text-[#8A877E]">Live GPU Fleet:</span>
          {workers.map((w) => (
            <span
              key={w.workerId}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E2DA] bg-[#F8F7F3] px-2.5 py-0.5"
            >
              <span className={`h-2 w-2 rounded-full ${w.busy ? "bg-amber-500" : "bg-emerald-500"}`} />
              <strong className="text-[#161614]">{w.workerName || w.workerId}</strong>
              <span className="font-mono text-[10px] text-[#6E6C65]">
                v{w.version || "?"} · {w.busy ? w.activeLabel || "Rendering" : "Idle Ready"}
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Main 2-Column Director Layout */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          {/* Optical Camera Presets */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
                Higgsfield Camera Movement Deck (12 Cinema Physics)
              </span>
              <div className="flex items-center gap-1">
                {[16, 24, 35, 50, 85].map((mm) => (
                  <button
                    key={mm}
                    type="button"
                    onClick={() => setFocalMm(mm)}
                    className={`rounded px-2 py-0.5 font-mono text-[11px] transition ${
                      focalMm === mm
                        ? "bg-[#C84B31] text-white"
                        : "border border-[#E5E2DA] bg-white text-[#5E5C55] hover:border-[#161614]"
                    }`}
                  >
                    {mm}mm
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {HIGGSFIELD_CAMERA_PRESETS.map((p) => {
                const act = cameraId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectCamera(p.id)}
                    className={`rounded-lg border p-2.5 text-left transition ${
                      act
                        ? "border-[#C84B31] bg-[#FFF5F2] shadow-xs"
                        : "border-[#E5E2DA] bg-white hover:border-[#161614]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className={act ? "text-[#C84B31] font-semibold" : "text-[#8A877E]"}>{p.category}</span>
                      <span className="text-[#5E5C55]">{p.focalMm}mm</span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[#161614]">{p.name}</div>
                    <div className="mt-0.5 text-[10px] text-[#6E6C65] truncate">{p.vector}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Anti-Morph Safe-Zone + Era Lock + Character Cast Chips */}
          <div className="grid gap-3 rounded-lg border border-[#E5E2DA] bg-white p-3.5 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#161614]">Motion Intensity ({intensity}/10)</span>
                <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${safeZone.tone}`}>
                  {safeZone.label}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
                className="mt-2 w-full accent-[#C84B31]"
              />
            </div>

            <div className="flex flex-col justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-medium text-[#161614]">
                <input
                  type="checkbox"
                  checked={eraGuard}
                  onChange={(e) => setEraGuard(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#C84B31]"
                />
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                First-Age Era Guardrail Lock (Bans modern windows/text)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {bundle.characters.slice(0, 6).map((ch) => {
                  const act = selectedCast.includes(ch.name);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() =>
                        setSelectedCast((prev) =>
                          prev.includes(ch.name) ? prev.filter((x) => x !== ch.name) : [...prev.slice(-2), ch.name]
                        )
                      }
                      className={`rounded-full border px-2 py-0.5 text-[11px] transition ${
                        act
                          ? "border-[#C84B31] bg-[#C84B31] text-white"
                          : "border-[#E5E2DA] bg-[#F8F7F3] text-[#3F3E39] hover:border-[#161614]"
                      }`}
                    >
                      {ch.name.split("(")[0].trim()}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Hardware Profile + Prompt + Cost Estimator + Actions */}
        <div className="space-y-3.5 lg:col-span-5">
          <div className="rounded-lg border border-[#E5E2DA] bg-white p-3.5 space-y-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                Local Model Profile (Hardware-Matched)
              </label>
              <select
                value={profileId}
                onChange={(e) => setProfileId(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#DED8CC] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614]"
              >
                {PRODUCTION_PROFILES.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.name} — Saves ~${pr.savingsUsd}
                  </option>
                ))}
              </select>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {LOCAL_MODEL_BENCHMARKS.slice(0, 4).map((m) => (
                  <span key={m.id} className="rounded bg-[#F2EFE7] px-1.5 py-0.5 font-mono text-[10px] text-[#5E5C55]">
                    {m.name.split("(")[0].trim()} · {m.vramGb}GB · {m.avgSec}s
                  </span>
                ))}
              </div>
            </div>

            {quickPath === "episode" && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-mono text-[10px] text-[#6E6C65]">Series Part</label>
                  <select
                    value={epNum}
                    onChange={(e) => setEpNum(Number(e.target.value))}
                    className="mt-0.5 w-full rounded border border-[#DED8CC] bg-[#FAF9F5] px-2 py-1 text-xs"
                  >
                    {[5, 6, 7, 8, 9].map((n) => (
                      <option key={n} value={n}>
                        Part {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#6E6C65]">Voice Cast</label>
                  <select
                    value={voiceMode}
                    onChange={(e) => setVoiceMode(e.target.value as "multi_cast" | "chronicler_solo")}
                    className="mt-0.5 w-full rounded border border-[#DED8CC] bg-[#FAF9F5] px-2 py-1 text-xs"
                  >
                    <option value="multi_cast">Multi-Cast</option>
                    <option value="chronicler_solo">Solo George</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] text-[#6E6C65]">-14 LUFS Bed</label>
                  <select
                    value={scorePreset}
                    onChange={(e) => setScorePreset(e.target.value as "auto" | "valinor_harp" | "battle_wind" | "rain_hearth")}
                    className="mt-0.5 w-full rounded border border-[#DED8CC] bg-[#FAF9F5] px-2 py-1 text-xs"
                  >
                    <option value="auto">Auto Mood</option>
                    <option value="valinor_harp">Valinor Harp</option>
                    <option value="battle_wind">Battle Wind</option>
                    <option value="rain_hearth">Rain &amp; Hearth</option>
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                Shot / Scene Action Direction
              </label>
              <textarea
                rows={2}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#DED8CC] bg-[#FAF9F5] p-2 text-xs text-[#161614]"
              />
              <div className="mt-1.5 rounded bg-[#161614] p-2 font-mono text-[10px] leading-relaxed text-[#E7E3D9]">
                <span className="text-[#F4D38B]">OPTICAL COMPILED:</span> {compiledPrompt.slice(0, 210)}...
              </div>
            </div>

            {planPreview && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900 space-y-1">
                <div className="font-semibold flex items-center justify-between">
                  <span>{planPreview.target}</span>
                  <span>~{planPreview.estimatedHours} hrs · $0 Local</span>
                </div>
                <div className="font-mono text-[10px]">
                  Hero FLUX+H3: {planPreview.tiers.tier1HeroH3.beats} · Dual-GPU LTX: {planPreview.tiers.tier2NarrativeDualGpu.beats} · Zero-GPU 2.5D: {planPreview.tiers.tier3Native1080p25D.beats}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handlePlanOrDispatch("shot_preview", "image")}
                disabled={busyAction !== null}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#C84B31] px-3 py-2 text-xs font-semibold text-white hover:bg-[#AE3D26] disabled:opacity-60"
              >
                {busyAction === "shot_previewimage" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Test Keyframe (~{activePreset.focalMm}mm)
              </button>
              <button
                type="button"
                onClick={() => handlePlanOrDispatch("shot_preview", "video")}
                disabled={busyAction !== null}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#161614] bg-white px-3 py-2 text-xs font-semibold text-[#161614] hover:bg-[#EFECE6]"
              >
                {busyAction === "shot_previewvideo" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Video className="h-3.5 w-3.5" />}
                Test Motion Clip (~36s)
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handlePlanOrDispatch("episode_plan")}
                disabled={busyAction !== null}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#DED8CC] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
              >
                <Layers className="h-3.5 w-3.5" /> Compute 3-Tier Plan &amp; Savings
              </button>
              <button
                type="button"
                onClick={() => handlePlanOrDispatch("episode_batch")}
                disabled={busyAction !== null}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#161614] px-3 py-1.5 text-xs font-semibold text-[#F4D38B] hover:bg-[#2A2823]"
              >
                <Film className="h-3.5 w-3.5" /> Launch Episode Batch
              </button>
            </div>
            {statusNote && (
              <div className="flex items-start gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{statusNote}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
