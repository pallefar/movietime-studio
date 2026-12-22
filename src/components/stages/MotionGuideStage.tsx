"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  CheckCircle2,
  Clapperboard,
  Code2,
  Copy,
  Cpu,
  Film,
  GitBranch,
  Layers,
  Loader2,
  Maximize2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  Sparkles,
  Trophy,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  CPP_PROMPT_TEMPLATES,
  PRODUCTION_FORMAT_OPTIONS,
  VIDEO_ENGINE_OPTIONS,
  compileMotionGuidedPrompt,
  computeShotTimings,
  type CppMotionGuideProject,
  type LlmProviderId,
  type ProductionFormat,
  type VideoTargetEngine,
} from "@/lib/cpp-motion-guide";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle, StudioStage } from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  onBundleUpdate: (bundle: ProjectBundle) => void;
  onOpenInTimeline: (episodeId: string) => void;
  onNavigateStage?: (stage: StudioStage) => void;
  preferredFilmSlug?: string | null;
}

type WorkflowStep = 1 | 2 | 3 | 4 | 5;

interface ToolchainInfo {
  ok: boolean;
  platform: string;
  renderer: string;
  details: string;
}

export function MotionGuideStage({
  bundle,
  onBundleUpdate,
  onOpenInTimeline,
  onNavigateStage,
  preferredFilmSlug,
}: Props) {
  const projectId = bundle.project.id;
  const [loading, setLoading] = useState(true);
  const [toolchain, setToolchain] = useState<ToolchainInfo | null>(null);
  const [films, setFilms] = useState<CppMotionGuideProject[]>([]);
  const [active, setActive] = useState<CppMotionGuideProject | null>(null);
  const [step, setStep] = useState<WorkflowStep>(1);
  const [previewMode, setPreviewMode] = useState<"shaded" | "wire" | "depth">("shaded");
  const [mediaPreview, setMediaPreview] = useState<{ src: string; title: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [renderLog, setRenderLog] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newSlug, setNewSlug] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newIdea, setNewIdea] = useState("");
  const [newDuration, setNewDuration] = useState(20);
  const [newFormat, setNewFormat] = useState<ProductionFormat>("series_episode");
  // AI Director state
  const [showAiDirector, setShowAiDirector] = useState(false);
  const [llmProvider, setLlmProvider] = useState<LlmProviderId>("gemini");
  const [llmApiKey, setLlmApiKey] = useState("");
  const [llmModel, setLlmModel] = useState("");
  const [llmBaseUrl, setLlmBaseUrl] = useState("");
  const [directorNote, setDirectorNote] = useState("");
  const [selectedChapterId, setSelectedChapterId] = useState("");
  // Multi-scene Movie/Series stitcher
  const [stitchSlugs, setStitchSlugs] = useState<string[]>([]);
  const [stitchTitle, setStitchTitle] = useState("Full C++ Motion Sequence");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("movietime_cpp_llm_cfg");
      if (saved) {
        const c = JSON.parse(saved);
        if (c.provider) setLlmProvider(c.provider);
        if (c.apiKey) setLlmApiKey(c.apiKey);
        if (c.model) setLlmModel(c.model);
        if (c.baseUrl) setLlmBaseUrl(c.baseUrl);
      }
    } catch {}
  }, []);

  const persistLlmConfig = (p: LlmProviderId, k: string, m: string, u: string) => {
    try {
      localStorage.setItem(
        "movietime_cpp_llm_cfg",
        JSON.stringify({ provider: p, apiKey: k, model: m, baseUrl: u })
      );
    } catch {}
  };

  const loadFilms = useCallback(async (preferredSlug?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = preferredSlug ? `?slug=${encodeURIComponent(preferredSlug)}` : "";
      const res = await fetch(`/api/motion-guide${qs}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed to load C++ Motion Guide");
      setToolchain(data.toolchain);
      setFilms(data.films || []);
      const picked =
        (preferredSlug && (data.films || []).find((f: CppMotionGuideProject) => f.slug === preferredSlug)) ||
        (data.films || []).find((f: CppMotionGuideProject) => f.slug === "turin-glaurung") ||
        data.activeFilm ||
        (data.films || [])[0] ||
        null;
      setActive(picked);
      if (picked && stitchSlugs.length === 0) {
        setStitchSlugs([picked.slug]);
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFilms(preferredFilmSlug || undefined);
  }, [loadFilms, preferredFilmSlug]);

  useEffect(() => {
    if (!showNewModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowNewModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showNewModal]);

  const timedShots = useMemo(() => {
    if (!active) return [];
    return computeShotTimings(active.shots, active.fps || 24);
  }, [active]);

  const totalFrames = useMemo(
    () => timedShots.reduce((acc, s) => acc + s.frames, 0),
    [timedShots]
  );

  const compiledPrompt = useMemo(() => {
    if (!active) return "";
    return compileMotionGuidedPrompt(active);
  }, [active]);

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSave = async () => {
    if (!active) return;
    setBusyAction("save");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/motion-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", projectId, project: active }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Save failed");
      setActive(data.project);
      setFilms(data.films || films);
      setStatusMsg(`Saved ${active.slug}/film.cpp and project.json.`);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRenderFull = async (includeWireframe = false) => {
    if (!active) return;
    setBusyAction(includeWireframe ? "render_wire" : "render");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/motion-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "render",
          projectId,
          project: active,
          includeWireframe,
          includePerShot: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Render failed");
      setActive(data.project);
      setFilms(data.films || films);
      setRenderLog(data.log || "");
      const r = data.project?.lastRender;
      setStatusMsg(
        `Rendered ${r?.totalFrames || totalFrames} frames (${r?.durationSec || 0}s) on ${r?.renderer || "Metal"} in ${r?.exportSec || 0}s!`
      );
      if (includeWireframe) setPreviewMode("wire");
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRenderShot = async (shotNumber: number) => {
    if (!active) return;
    setBusyAction(`shot_${shotNumber}`);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/motion-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "render_shot",
          projectId,
          project: active,
          shotNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Shot render failed");
      setActive(data.project);
      setRenderLog(data.log || "");
      setStatusMsg(`Re-rendered Shot ${shotNumber} cleanly on GPU!`);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncToEditor = async (openImmediately: boolean) => {
    if (!active) return;
    setBusyAction("sync_editor");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/motion-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_to_editor",
          projectId,
          project: active,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Sync to Video Editor failed");
      setActive(data.project);
      if (data.bundle) onBundleUpdate(data.bundle);
      setStatusMsg(
        `Loaded C++ 3D Motion Guide + Narration & Dialogue audio into Video Editor (Episode: ${data.episodeId})!`
      );
      if (openImmediately && data.episodeId) {
        onOpenInTimeline(data.episodeId);
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleQueueFinalGeneration = async () => {
    if (!active) return;
    setBusyAction("generate_final");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/motion-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "queue_final_generation",
          projectId,
          project: active,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Final generation queue failed");
      setStatusMsg(
        `Approved! Saved generation package to ${data.manifestPath}` +
          (data.cloudJobsEnqueued > 0
            ? ` and enqueued ${data.cloudJobsEnqueued} shot jobs to Cloud Studio!`
            : " (ready for your selected video backend).")
      );
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunAiDirector = async (
    action: "generate_shot_list" | "generate_cpp_scene" | "revise_cpp_scene",
    autoRender = false
  ) => {
    if (!active) return;
    persistLlmConfig(llmProvider, llmApiKey, llmModel, llmBaseUrl);
    setBusyAction(`ai_${action}`);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const ch = bundle.chapters.find((c) => c.id === selectedChapterId);
      const res = await fetch("/api/motion-guide/ai-director", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          provider: llmProvider,
          apiKey: llmApiKey || undefined,
          model: llmModel || undefined,
          baseUrl: llmBaseUrl || undefined,
          project: active,
          instruction: directorNote,
          bookExcerpt: ch?.content,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "AI Director request failed");
      const updated = data.project as CppMotionGuideProject;
      setActive(updated);
      await fetch("/api/motion-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", projectId, project: updated }),
      });
      setStatusMsg(
        `AI Director (${data.llm?.provider}/${data.llm?.model}) completed ${action.replace(/_/g, " ")}!`
      );
      if (autoRender && (action === "generate_cpp_scene" || action === "revise_cpp_scene")) {
        const rRes = await fetch("/api/motion-guide", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "render",
            projectId,
            project: updated,
            includePerShot: true,
          }),
        });
        const rData = await rRes.json();
        if (rRes.ok && rData.ok) {
          setActive(rData.project);
          setRenderLog(rData.log || "");
          setStatusMsg(
            `AI Director updated film.cpp and re-rendered on ${rData.project?.lastRender?.renderer || "GPU"} in ${rData.project?.lastRender?.exportSec || 0}s!`
          );
          setStep(2);
        }
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleStitchSequence = async () => {
    if (!stitchSlugs.length) {
      setErrorMsg("Select at least one C++ scene to stitch into a full movie/episode timeline.");
      return;
    }
    setBusyAction("stitch");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/motion-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "stitch_sequence",
          projectId,
          slugs: stitchSlugs,
          sequenceTitle: stitchTitle,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Stitch failed");
      if (data.bundle) onBundleUpdate(data.bundle);
      setStatusMsg(
        `Stitched ${stitchSlugs.length} scenes (${data.totalShots} shots, ${data.totalDurationSec}s) into Video Editor!`
      );
      if (data.episodeId) onOpenInTimeline(data.episodeId);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateNewFilm = async () => {
    const slug = newSlug.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
    if (!slug) {
      setErrorMsg("Enter a lowercase film slug (e.g. turin-glaurung).");
      return;
    }
    const frames = Math.max(24, Math.round((newDuration || 20) * 24));
    const half = Math.floor(frames / 2);
    const created: CppMotionGuideProject = {
      slug,
      title: newTitle.trim() || slug,
      subtitle: `${newDuration}s C++ 3D Motion Guide`,
      bookSource: bundle.project.title || "Custom Scene",
      idea: newIdea.trim() || "Action and dialogue scene blocked in C++ 3D before final AI video generation.",
      locationWeather: "Atmospheric exterior, cinematic directional light",
      subjectsScale: "Human characters ~1.8m tall, metric scale",
      fps: 24,
      targetDurationSec: newDuration,
      productionFormat: newFormat,
      targetEngine: "happywan_higgsfield",
      colorKey: "Gold = Hero, Crimson = Antagonist, Slate = Architecture, Sand = Ground",
      continuityRules: "Keep character screen direction, scale, and lighting consistent across every cut.",
      visualStyle: "Cinematic 16:9 painterly realism, rich chiaroscuro lighting, natural lens falloff.",
      audioDesign: "Narration + character dialogue + environmental SFX timed to cuts.",
      exclusions: "No greybox shapes, no marker colours, no text overlays or black bars.",
      consistencyCheck: "Match every cut, lens, and camera path from @video1.",
      shots: [
        {
          shotNumber: 1,
          name: "Establish",
          frames: half,
          lensMm: 35,
          cameraPosition: "Low eye-level wide",
          cameraMove: "Slow push-in",
          action: "Establish the setting and primary characters.",
          viewerLearns: "Where we are and who faces whom.",
          dialogue: [],
        },
        {
          shotNumber: 2,
          name: "Confrontation",
          frames: frames - half,
          lensMm: 65,
          cameraPosition: "Over-the-shoulder medium",
          cameraMove: "Tracking arc",
          action: "Primary action and dialogue beat.",
          viewerLearns: "The stakes of the confrontation.",
          dialogue: [],
        },
      ],
      references: [],
      cppCode: `#include "film.hpp"

void stage(Scene& s, Beat& t) {
    if (t.shot == 0) s.camera({-4.0 + 1.5*t.u, 1.8, 7.5}, {0, 1.3, 0}, 35);
    else             s.camera({2.2 - 0.8*t.u, 1.6, 3.8}, {0, 1.4, 0}, 65);
    s.group = GROUND;
    s.box({}, {0, -0.1, 0}, {60, 0.2, 60}, 0x6b6a64);
    s.group = LEAD;
    s.box({}, {-1.2 + 0.5*t.u, 0.9, 0}, {0.5, 1.8, 0.35}, 0xd99b26);
    s.group = SECOND;
    s.box({}, {1.4, 1.0, 0}, {0.6, 2.0, 0.4}, 0xb8332a);
}
const Film film{24, {{"Establish", ${half}, stage}, {"Confrontation", ${frames - half}, stage}}};
`,
      updatedAt: new Date().toISOString(),
    };
    setActive(created);
    setShowNewModal(false);
    setNewSlug("");
    setNewTitle("");
    setNewIdea("");
    setBusyAction("save");
    try {
      const res = await fetch("/api/motion-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", projectId, project: created }),
      });
      const data = await res.json();
      if (data.ok) {
        setActive(data.project);
        setFilms(data.films || []);
        setStatusMsg(`Created new C++ film '${slug}'. Click Render C++ (Metal) to preview!`);
      }
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-[#8A877E] gap-2">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Loading C++ 3D Motion Guide Premium Workflow...</span>
      </div>
    );
  }

  const depthRelPath = active?.slug
    ? active.slug === "turin-glaurung"
      ? `projects/${projectId}/motion_guides/turin-glaurung/turin-glaurung-depth.mp4`
      : `projects/${projectId}/motion_guides/${active.slug}/${active.slug}-depth.mp4`
    : undefined;

  const activeVideoSrc =
    previewMode === "wire" && active?.lastRender?.wireVideoPath
      ? mediaUrl(active.lastRender.wireVideoPath)
      : previewMode === "depth" && depthRelPath
        ? mediaUrl(depthRelPath)
        : mediaUrl(active?.lastRender?.fullVideoPath);

  return (
    <div className="space-y-5 text-[#161614]">
      {/* Unified Studio Editorial Header */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C84B31]">
              <Cpu className="w-3.5 h-3.5" />
              <span>Backend Workflow · C++ 3D Motion Guide</span>
              {toolchain && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    toolchain.ok
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-amber-50 text-amber-700 border border-amber-200"
                  }`}
                >
                  {toolchain.ok ? `GPU Ready · ${toolchain.renderer}` : "Toolchain Check Needed"}
                </span>
              )}
            </div>
            <h2 className="mt-1 font-editorial text-2xl font-normal text-[#161614]">
              Direct Camera, Action &amp; Dialogue in C++ 3D
            </h2>
            <p className="mt-1 text-xs text-[#5E5C55] max-w-3xl leading-relaxed">
              Block full movie scenes, series episodes, or shorts in native C++17 (renders 1080p 24fps on
              Apple Metal / Windows Direct3D 11 in ~2s), preview with broadcast-mastered narration &amp;
              dialogue in the Pro NLE Timeline, and only spend AI video compute once you love the cut.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={active?.slug || ""}
              onChange={(e) => {
                const f = films.find((x) => x.slug === e.target.value);
                if (f) setActive(f);
              }}
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-1.5 text-xs font-semibold text-[#161614] focus:border-[#161614] focus:outline-none"
            >
              {films.map((f) => (
                <option key={f.slug} value={f.slug}>
                  {f.title} ({f.slug})
                </option>
              ))}
            </select>
            <button
              onClick={() => setShowAiDirector((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                showAiDirector
                  ? "bg-[#C84B31] text-white"
                  : "border border-[#E5E2DA] bg-[#FAF9F5] text-[#161614] hover:border-[#C84B31] hover:text-[#C84B31]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> AI Director (LLM)
            </button>
            <button
              onClick={() => setShowNewModal((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              <Plus className="w-3.5 h-3.5" /> New Scene
            </button>
            {onNavigateStage && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateStage("comfyui")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#C84B31]"
                >
                  <GitBranch className="w-3.5 h-3.5 text-[#C84B31]" /> ComfyUI Pro
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateStage("showdown")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#C84B31]/40 bg-[#FDF6F4] px-3 py-1.5 text-xs font-semibold text-[#C84B31] hover:bg-[#C84B31] hover:text-white transition"
                >
                  <Trophy className="w-3.5 h-3.5" /> Compare in Showdown
                </button>
              </>
            )}
          </div>
        </div>

        {/* Unified Action Toolbar */}
        {active && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E5E2DA] pt-4">
            <button
              onClick={() => handleRenderFull(false)}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-50"
            >
              {busyAction === "render" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              Compile &amp; Render C++ 3D ({totalFrames}f)
            </button>
            <button
              onClick={() => handleRenderFull(true)}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-50"
            >
              {busyAction === "render_wire" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
              + Wireframe Pass
            </button>
            <button
              onClick={() => handleSyncToEditor(true)}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
            >
              {busyAction === "sync_editor" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scissors className="w-3.5 h-3.5" />}
              Load C++ Previz + Dialogue into Video Editor
            </button>
            <button
              onClick={handleSave}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-2 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614] disabled:opacity-50"
            >
              {busyAction === "save" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save
            </button>
            <div className="ml-auto flex items-center gap-2">
              <span className="text-[11px] font-medium text-[#8A877E]">Target Engine:</span>
              <select
                value={active.targetEngine}
                onChange={(e) =>
                  setActive({ ...active, targetEngine: e.target.value as VideoTargetEngine })
                }
                className="rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs font-medium text-[#161614]"
              >
                {VIDEO_ENGINE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Status / Error Notifications */}
      {statusMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {/* AI Director (LLM API) Panel */}
      {showAiDirector && active && (
        <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F5] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-[#C84B31] flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              AI Director (Multi-LLM API · Works Locally &amp; on Cloud Studio)
            </div>
            <div className="text-[11px] text-[#8A877E]">
              Supports Gemini, OpenAI, OpenRouter, Anthropic Claude, or Local Ollama
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
            <select
              value={llmProvider}
              onChange={(e) => setLlmProvider(e.target.value as LlmProviderId)}
              className="rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-xs text-[#161614]"
            >
              <option value="gemini">Google Gemini (Default)</option>
              <option value="openai">OpenAI (GPT-4o / o3)</option>
              <option value="openrouter">OpenRouter (Any Model)</option>
              <option value="anthropic">Anthropic Claude</option>
              <option value="ollama">Local Ollama (Free)</option>
            </select>
            <input
              type="password"
              value={llmApiKey}
              onChange={(e) => setLlmApiKey(e.target.value)}
              placeholder="API Key (optional if set in Settings/env)"
              className="rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-xs text-[#161614]"
            />
            <input
              value={llmModel}
              onChange={(e) => setLlmModel(e.target.value)}
              placeholder="Model override (e.g. gemini-2.5-flash, gpt-4o)"
              className="rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-xs text-[#161614]"
            />
            <select
              value={selectedChapterId}
              onChange={(e) => setSelectedChapterId(e.target.value)}
              className="rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-xs text-[#161614]"
            >
              <option value="">Attach Book Chapter (optional)...</option>
              {bundle.chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  Ch {ch.chapterIndex}: {ch.title}
                </option>
              ))}
            </select>
          </div>

          <textarea
            value={directorNote}
            onChange={(e) => setDirectorNote(e.target.value)}
            rows={2}
            placeholder="Director instructions (e.g., 'Create a 45s battle sequence from this chapter with 10 shots' OR 'Make Shot 4 faster, lower camera 0.4m, and add sparks')..."
            className="w-full rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-xs text-[#161614]"
          />

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleRunAiDirector("generate_shot_list", false)}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {busyAction === "ai_generate_shot_list" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Clapperboard className="w-3.5 h-3.5" />}
              1. AI Generate Shot List + Dialogue
            </button>
            <button
              onClick={() => handleRunAiDirector("generate_cpp_scene", true)}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
            >
              {busyAction === "ai_generate_cpp_scene" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Code2 className="w-3.5 h-3.5" />}
              2. AI Write C++ 3D Scene &amp; Render
            </button>
            <button
              onClick={() => handleRunAiDirector("revise_cpp_scene", true)}
              disabled={Boolean(busyAction)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-950/60 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-900/60 disabled:opacity-50"
            >
              {busyAction === "ai_revise_cpp_scene" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              3. AI Revise C++ From Note &amp; Re-Render
            </button>
          </div>
        </div>
      )}

      {/* New Film Drawer */}
      {showNewModal && (
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 space-y-3">
          <div className="text-sm font-semibold text-[#161614]">Create New C++ 3D Scene (Movie / Series / Short / Trailer)</div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <select
              value={newFormat}
              onChange={(e) => {
                const fmt = e.target.value as ProductionFormat;
                setNewFormat(fmt);
                const opt = PRODUCTION_FORMAT_OPTIONS.find((o) => o.id === fmt);
                if (opt) setNewDuration(opt.defaultDurationSec);
              }}
              className="rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-sm text-[#161614]"
            >
              {PRODUCTION_FORMAT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <input
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              placeholder="slug (e.g. nargothrond-sc2)"
              className="rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-sm text-[#161614]"
            />
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Scene Title"
              className="rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-sm text-[#161614]"
            />
            <input
              type="number"
              min={4}
              max={180}
              value={newDuration}
              onChange={(e) => setNewDuration(Number(e.target.value))}
              placeholder="Duration (sec)"
              className="rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-sm text-[#161614]"
            />
            <button
              onClick={handleCreateNewFilm}
              className="rounded-lg bg-[#C84B31] px-3 py-2 text-sm font-semibold text-white hover:bg-[#b03e26]"
            >
              Create Scene
            </button>
          </div>
          <textarea
            value={newIdea}
            onChange={(e) => setNewIdea(e.target.value)}
            rows={2}
            placeholder="Describe the book scene, action, and conversation..."
            className="w-full rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-sm text-[#161614]"
          />
        </div>
      )}

      {/* 5-Step Pipeline Tabs */}
      {active && (
        <>
          <div className="flex flex-wrap gap-2">
            {(
              [
                [1, "1. Shot List & Narrative", Clapperboard],
                [2, "2. C++ 3D Scene & Preview", Code2],
                [3, "3. Reference Images (@image)", Film],
                [4, "4. Video Prompt & Library", Sparkles],
                [5, "5. Video Editor & Generate", Wand2],
              ] as const
            ).map(([num, label, Icon]) => (
              <button
                key={num}
                onClick={() => setStep(num)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                  step === num
                    ? "bg-[#161614] text-white shadow-xs"
                    : "border border-[#E5E2DA] bg-white text-[#5E5C55] hover:bg-zinc-800"
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>

          {/* STEP 1: SHOT LIST & NARRATIVE */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-xl border border-[#E5E2DA] bg-white p-4">
                <div>
                  <div className="text-xs uppercase text-[#8A877E]">Book Source</div>
                  <div className="mt-0.5 text-sm font-semibold text-[#161614]">{active.bookSource}</div>
                  <p className="mt-1 text-xs text-[#8A877E]">{active.idea}</p>
                </div>
                <div>
                  <div className="text-xs uppercase text-[#8A877E]">Location &amp; Scale</div>
                  <div className="mt-0.5 text-xs text-[#161614]">{active.locationWeather}</div>
                  <div className="mt-1 text-xs text-[#8A877E]">{active.subjectsScale}</div>
                </div>
                <div>
                  <div className="text-xs uppercase text-[#8A877E]">Exact Frame Budget</div>
                  <div className="mt-0.5 text-lg font-bold text-[#C84B31]">
                    {totalFrames} frames · {(totalFrames / (active.fps || 24)).toFixed(2)}s @ {active.fps || 24} fps
                  </div>
                  <div className="text-xs text-[#8A877E]">
                    {timedShots.length} hard-cut shots · {active.lastRender?.renderer || "Not rendered yet"}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E5E2DA] bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E5E2DA] bg-[#EFECE6] text-xs uppercase text-[#8A877E]">
                    <tr>
                      <th className="px-3 py-2.5">Shot</th>
                      <th className="px-3 py-2.5">Time / Frames</th>
                      <th className="px-3 py-2.5">Lens &amp; Camera</th>
                      <th className="px-3 py-2.5">3D Blocking Action</th>
                      <th className="px-3 py-2.5">Narration &amp; Dialogue</th>
                      <th className="px-3 py-2.5 text-right">Single-Shot</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E2DA]">
                    {timedShots.map((sh) => (
                      <tr key={sh.shotNumber} className="hover:bg-[#FAF9F5] align-top">
                        <td className="px-3 py-3 font-semibold text-[#161614] whitespace-nowrap">
                          {sh.shotNumber}. {sh.name}
                        </td>
                        <td className="px-3 py-3 text-xs text-[#C84B31] whitespace-nowrap font-mono">
                          {sh.startSec}s–{sh.endSec}s
                          <div className="text-[#8A877E]">
                            {sh.frames}f ({sh.startFrame}–{sh.endFrame})
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs text-[#5E5C55]">
                          <span className="font-semibold text-[#C84B31]">{sh.lensMm}mm</span> · {sh.cameraMove}
                          <div className="text-[#8A877E] mt-0.5">{sh.cameraPosition}</div>
                        </td>
                        <td className="px-3 py-3 text-xs text-[#161614] max-w-xs">
                          {sh.action}
                          {sh.sfxCue && (
                            <div className="mt-1 text-[11px] text-[#161614]">SFX: {sh.sfxCue}</div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-xs max-w-xs space-y-1.5">
                          {sh.dialogue.length === 0 ? (
                            <span className="text-[#8A877E] italic">Visual / SFX beat</span>
                          ) : (
                            sh.dialogue.map((d) => (
                              <div
                                key={d.id}
                                className="rounded-md border border-[#E5E2DA] bg-[#FAF9F5] p-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`text-[11px] font-semibold uppercase ${
                                      d.role === "narrator" ? "text-[#C84B31]" : "text-emerald-700"
                                    }`}
                                  >
                                    {d.speaker} ({d.role})
                                  </span>
                                  {d.audioPath && (
                                    <button
                                      onClick={() => new Audio(mediaUrl(d.audioPath)).play()}
                                      className="inline-flex items-center gap-1 text-[11px] text-[#161614] hover:text-sky-200"
                                    >
                                      <Volume2 className="w-3 h-3" /> Play
                                    </button>
                                  )}
                                </div>
                                <div className="mt-0.5 text-[#161614]">&ldquo;{d.text}&rdquo;</div>
                              </div>
                            ))
                          )}
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => handleRenderShot(sh.shotNumber)}
                            disabled={Boolean(busyAction)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614] hover:bg-[#EFECE6] disabled:opacity-50"
                          >
                            {busyAction === `shot_${sh.shotNumber}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            Re-render
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STEP 2: C++ 3D SCENE & LIVE PREVIEW */}
          {step === 2 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-[#161614] flex items-center gap-2">
                    <Box className="w-4 h-4 text-[#C84B31]" />
                    1080p C++ 3D Motion Guide Preview
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewMode("shaded")}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                        previewMode === "shaded"
                          ? "bg-[#161614] text-white"
                          : "border border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55] hover:text-[#161614]"
                      }`}
                    >
                      Shaded
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("depth")}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                        previewMode === "depth"
                          ? "bg-[#C84B31] text-white"
                          : "border border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55] hover:text-[#161614]"
                      }`}
                    >
                      Depth Pass
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("wire")}
                      disabled={!active.lastRender?.wireVideoPath}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium disabled:opacity-40 ${
                        previewMode === "wire"
                          ? "bg-[#161614] text-white"
                          : "border border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55] hover:text-[#161614]"
                      }`}
                    >
                      Wireframe
                    </button>
                    {activeVideoSrc && (
                      <button
                        type="button"
                        onClick={() =>
                          setMediaPreview({
                            src: activeVideoSrc,
                            title: `${active.title} (${previewMode})`,
                          })
                        }
                        aria-label="Expand C++ preview"
                        className="rounded-md border border-[#E5E2DA] bg-white p-1.5 text-[#161614] hover:border-[#161614]"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {activeVideoSrc ? (
                  <video
                    key={activeVideoSrc}
                    src={activeVideoSrc}
                    controls
                    loop
                    className="w-full aspect-video rounded-lg bg-black border border-[#E5E2DA]"
                  />
                ) : (
                  <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-[#E5E2DA] bg-zinc-950 text-sm text-[#8A877E]">
                    Click &ldquo;Compile &amp; Render C++ 3D&rdquo; above to preview on Metal GPU.
                  </div>
                )}

                <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-3 text-xs text-[#5E5C55]">
                  <div className="font-semibold text-[#161614] mb-1">Guide Color Key</div>
                  <div>{active.colorKey}</div>
                </div>

                {renderLog && (
                  <pre className="max-h-40 overflow-auto rounded-lg border border-[#E5E2DA] bg-black p-3 text-[11px] text-emerald-700 font-mono">
                    {renderLog}
                  </pre>
                )}
              </div>

              <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm font-semibold text-[#161614] font-mono">
                    local_engines/cpp-motion-guide/films/{active.slug}/film.cpp
                  </div>
                  <button
                    onClick={() => handleRenderFull(false)}
                    disabled={Boolean(busyAction)}
                    className="inline-flex items-center gap-1 rounded bg-[#C84B31] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#b03e26]"
                  >
                    <Play className="w-3 h-3" /> Save &amp; Re-Render
                  </button>
                </div>
                <textarea
                  value={active.cppCode}
                  onChange={(e) => setActive({ ...active, cppCode: e.target.value })}
                  spellCheck={false}
                  className="flex-1 min-h-[420px] w-full rounded-lg border border-[#E5E2DA] bg-[#161614] p-3 font-mono text-xs text-zinc-100 leading-relaxed"
                />
              </div>
            </div>
          )}

          {/* STEP 3: REFERENCE IMAGES */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {active.references.map((ref) => (
                  <div
                    key={ref.id}
                    className="rounded-xl border border-[#E5E2DA] bg-white p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-violet-600/30 border border-violet-500/40 px-2 py-0.5 font-mono text-xs font-bold text-violet-200">
                          {ref.tag}
                        </span>
                        <span className="text-sm font-semibold text-[#161614]">{ref.title}</span>
                      </div>
                      <button
                        onClick={() => copyText(ref.id, ref.prompt)}
                        className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] bg-[#FAF9F5] px-2 py-1 text-xs text-[#161614] hover:bg-[#EFECE6]"
                      >
                        <Copy className="w-3 h-3" />
                        {copiedId === ref.id ? "Copied!" : "Copy"}
                      </button>
                    </div>
                    <div className="text-xs text-[#8A877E]">
                      Type: <span className="text-[#161614]">{ref.kind}</span> · Used in:{" "}
                      <span className="text-[#C84B31]">{ref.usedInShots}</span>
                    </div>
                    <p className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-3 text-xs text-[#5E5C55] leading-relaxed whitespace-pre-wrap">
                      {ref.prompt}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 4: MOTION-GUIDED VIDEO PROMPT & WHITEOUT LIBRARY */}
          {step === 4 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 rounded-xl border border-[#E5E2DA] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-[#161614]">
                      Compiled Motion-Guided Video Prompt ({active.targetEngine})
                    </div>
                    <div className="text-xs text-[#8A877E]">
                      Auto-assembled from your C++ 3D guide (@video1), reference sheets (@image1..N),
                      exact 24fps shot cuts, dialogue/narration, and continuity rules.
                    </div>
                  </div>
                  <button
                    onClick={() => copyText("compiled_prompt", compiledPrompt)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedId === "compiled_prompt" ? "Copied!" : "Copy Full Prompt"}
                  </button>
                </div>
                <pre className="max-h-[540px] overflow-auto rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-4 text-xs text-[#161614] whitespace-pre-wrap leading-relaxed font-mono">
                  {compiledPrompt}
                </pre>
              </div>

              <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 space-y-3">
                <div className="text-sm font-semibold text-[#161614]">
                  WHITEOUT &amp; C++ Prompt Library
                </div>
                <div className="space-y-2 max-h-[540px] overflow-auto pr-1">
                  {Object.values(CPP_PROMPT_TEMPLATES).map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-[#C84B31]">{tpl.title}</div>
                        <button
                          onClick={() => copyText(tpl.id, tpl.template)}
                          className="inline-flex items-center gap-1 rounded bg-white border border-[#E5E2DA] px-2 py-0.5 text-[11px] text-[#161614] hover:bg-[#EFECE6]"
                        >
                          <Copy className="w-3 h-3" />
                          {copiedId === tpl.id ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <pre className="text-[11px] text-[#8A877E] whitespace-pre-wrap line-clamp-4 font-mono">
                        {tpl.template}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: VIDEO EDITOR REVIEW & FINAL GENERATION */}
          {step === 5 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-3">
                  <div className="text-sm font-bold text-emerald-700 flex items-center gap-2">
                    <Scissors className="w-4 h-4" />
                    Step 5A · Review Single Scene in Video Editor
                  </div>
                  <p className="text-xs text-[#5E5C55] leading-relaxed">
                    Loads every C++ 3D shot clip (exact 24fps hard cuts), synthesizes spoken narration &amp;
                    character dialogue WAV tracks (macOS &amp; Windows), and assembles them on MovieTime
                    Studio&apos;s Pro NLE Timeline (<code className="text-emerald-700">Video Editor</code>).
                  </p>
                  <button
                    onClick={() => handleSyncToEditor(true)}
                    disabled={Boolean(busyAction)}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {busyAction === "sync_editor" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Scissors className="w-4 h-4" />
                    )}
                    Sync &amp; Open in Pro NLE Video Editor
                  </button>
                </div>

                <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-3">
                  <div className="text-sm font-bold text-[#C84B31] flex items-center gap-2">
                    <Wand2 className="w-4 h-4" />
                    Step 5B · Approve &amp; Generate Final AI Video
                  </div>
                  <p className="text-xs text-[#5E5C55] leading-relaxed">
                    Only click once you love the C++ 3D blocking, camera moves, and narrative pacing in the
                    Video Editor. Exports <code className="text-[#C84B31]">generation_package.json</code>{" "}
                    and queues shot jobs when targeting Local MLX or Windows RTX 3090.
                  </p>
                  <button
                    onClick={handleQueueFinalGeneration}
                    disabled={Boolean(busyAction)}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#C84B31] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
                  >
                    {busyAction === "generate_final" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    Approve &amp; Generate Final AI Video ({active.targetEngine})
                  </button>
                </div>
              </div>

              {/* Multi-Scene Movie / Series Stitcher */}
              <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-3">
                <div className="text-sm font-bold text-[#161614] flex items-center gap-2">
                  <Film className="w-4 h-4" />
                  Full Movie &amp; Series Multi-Scene Stitcher
                </div>
                <p className="text-xs text-[#5E5C55]">
                  Combine multiple C++ 3D scenes (Scene 1 + Scene 2 + Scene 3...) into one continuous
                  Feature Movie or Animated Series Episode in the Pro NLE Video Editor.
                </p>
                <div className="flex flex-wrap gap-2">
                  {films.map((f) => {
                    const checked = stitchSlugs.includes(f.slug);
                    return (
                      <label
                        key={f.slug}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs cursor-pointer ${
                          checked
                            ? "border-[#161614] bg-[#161614] text-white"
                            : "border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setStitchSlugs((prev) =>
                              prev.includes(f.slug)
                                ? prev.filter((x) => x !== f.slug)
                                : [...prev, f.slug]
                            )
                          }
                        />
                        {f.title} ({f.slug})
                      </label>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={stitchTitle}
                    onChange={(e) => setStitchTitle(e.target.value)}
                    placeholder="Full Movie / Episode Title"
                    className="rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-xs text-[#161614] min-w-[260px]"
                  />
                  <button
                    onClick={handleStitchSequence}
                    disabled={Boolean(busyAction) || stitchSlugs.length === 0}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                  >
                    {busyAction === "stitch" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scissors className="w-3.5 h-3.5" />}
                    Stitch {stitchSlugs.length} Scene(s) into Video Editor
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      <MediaPreviewModal
        open={Boolean(mediaPreview)}
        src={mediaPreview?.src}
        title={mediaPreview?.title}
        kind="video"
        onClose={() => setMediaPreview(null)}
      />
    </div>
  );
}
