"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Aperture,
  BookmarkPlus,
  Box,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  Columns2,
  Download,
  Eye,
  FlaskConical,
  GitBranch,
  LayoutGrid,
  Loader2,
  Maximize2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { StudioVisualMedia } from "@/components/ui/StudioVisualCard";
import { STUDIO_PLACES } from "@/lib/studio-visual-atlas";
import { mediaUrl } from "@/lib/media-url";
import type { ProjectBundle, StudioStage } from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  selectedEpisodeId?: string;
  onBundleUpdate?: (bundle: ProjectBundle) => void;
  onNavigateStage: (stage: StudioStage) => void;
  onInspectVideo?: (relPath: string) => void;
}

interface ShowdownVariant {
  id: string;
  label: string;
  workflow: string;
  engine: string;
  controlMode: string;
  videoPath?: string;
  notes: string;
  score: number;
}

interface ShowdownRun {
  id: string;
  title: string;
  sceneSlug: string;
  description: string;
  winnerVariantId?: string;
  variants: ShowdownVariant[];
  createdAt: string;
}

interface RtxSyncSummary {
  synced: number;
  completed?: number;
  claimed?: number;
  queued?: number;
  failed?: number;
  total: number;
  masterReady: boolean;
  hasDispatchedJobs?: boolean;
}

interface ProjectVideoItem {
  label: string;
  relPath: string;
  sizeMb: number;
}

type LayoutMode = "2up" | "4up" | "focus" | "wipe";

function fmtTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ShowdownStage({
  bundle,
  selectedEpisodeId,
  onBundleUpdate,
  onNavigateStage,
  onInspectVideo,
}: Props) {
  const projectId = bundle.project.id;
  const [loading, setLoading] = useState(true);
  const [showdowns, setShowdowns] = useState<ShowdownRun[]>([]);
  const [availableVideos, setAvailableVideos] = useState<ProjectVideoItem[]>([]);
  const [selectedShowdownId, setSelectedShowdownId] = useState<string>("showdown-turin-glaurung-60s");
  const [rtxSync, setRtxSync] = useState<RtxSyncSummary | null>(null);
  const [autoSync, setAutoSync] = useState(true);
  const [layout, setLayout] = useState<LayoutMode>("2up");
  const [focusVariantId, setFocusVariantId] = useState<string>("");
  const [wipeLeftId, setWipeLeftId] = useState<string>("");
  const [wipeRightId, setWipeRightId] = useState<string>("");
  const [wipePct, setWipePct] = useState(50);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [scrubTime, setScrubTime] = useState(0);
  const [scrubDuration, setScrubDuration] = useState(0);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [unmutedVariantId, setUnmutedVariantId] = useState<string>("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ src: string; title: string } | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [draftLlmBackend, setDraftLlmBackend] = useState<"codex" | "deepseek" | "deepseek_r1">("codex");
  const [draftingPrompt, setDraftingPrompt] = useState(false);
  const [pickedPaths, setPickedPaths] = useState<string[]>(["", "", "", ""]);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const handleDraftShowdownIdea = async () => {
    setDraftingPrompt(true);
    try {
      const place = STUDIO_PLACES[1] || STUDIO_PLACES[0];
      const idea =
        newDesc.trim() ||
        newTitle.trim() ||
        `${place.name}: Compare Mac M5 Max MLX vs Windows RTX 3090 ComfyUI on a 65mm anamorphic action sequence`;
      const res = await fetch("/api/prompt-enhancer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea,
          backend: draftLlmBackend,
          mode: "sfw",
          placeContext: place,
          targetArchitecture: "LTX-2.3 MLX vs Wan 2.1 Showdown",
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Prompt generation failed");
      if (data.sceneTitle && !newTitle.trim()) {
        setNewTitle(`${data.sceneTitle} · Showdown`);
      }
      if (data.positivePrompt) {
        setNewDesc(data.positivePrompt);
      }
      setMsg(`Drafted comparison brief via ${data.backendUsed || draftLlmBackend}!`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed drafting prompt");
    } finally {
      setDraftingPrompt(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(
        `/api/showdowns?projectId=${encodeURIComponent(projectId)}&includeMedia=1`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data.ok && Array.isArray(data.showdowns)) {
        setShowdowns(data.showdowns);
        if (data.rtxSync) setRtxSync(data.rtxSync);
        if (Array.isArray(data.availableVideos)) setAvailableVideos(data.availableVideos);
        if (
          data.showdowns.length &&
          !data.showdowns.some((r: ShowdownRun) => r.id === selectedShowdownId)
        ) {
          setSelectedShowdownId(data.showdowns[0].id);
        }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load Showdowns");
    } finally {
      setLoading(false);
    }
  }, [projectId, selectedShowdownId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!newOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNewOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newOpen]);

  const activeShowdown =
    showdowns.find((r) => r.id === selectedShowdownId) || showdowns[0] || null;

  // Ensure default audio solo & focus selection track the active showdown cleanly
  useEffect(() => {
    if (!activeShowdown) return;
    const withVideo = activeShowdown.variants.filter((v) => Boolean(v.videoPath));
    if (!withVideo.some((v) => v.id === unmutedVariantId)) {
      setUnmutedVariantId(withVideo[0]?.id || "");
    }
    if (!activeShowdown.variants.some((v) => v.id === focusVariantId)) {
      setFocusVariantId(withVideo[0]?.id || activeShowdown.variants[0]?.id || "");
    }
    if (!withVideo.some((v) => v.id === wipeLeftId)) {
      setWipeLeftId(withVideo[0]?.id || "");
    }
    if (!withVideo.some((v) => v.id === wipeRightId)) {
      setWipeRightId(withVideo[1]?.id || withVideo[0]?.id || "");
    }
  }, [activeShowdown, unmutedVariantId, focusVariantId, wipeLeftId, wipeRightId]);

  const syncControlAllVideos = (cmd: "play" | "pause" | "restart") => {
    Object.values(videoRefs.current).forEach((el) => {
      if (!el) return;
      el.playbackRate = playbackSpeed;
      if (cmd === "restart") {
        el.currentTime = 0;
        setScrubTime(0);
        el.play().catch(() => {});
      } else if (cmd === "play") {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    });
  };

  const seekAllVideos = (nextTime: number) => {
    const clamped = Math.max(0, Math.min(nextTime, scrubDuration || nextTime));
    setScrubTime(clamped);
    Object.values(videoRefs.current).forEach((el) => {
      if (!el) return;
      el.currentTime = clamped;
    });
  };

  const stepAllFrames = (deltaFrames: number) => {
    const next = Math.max(0, scrubTime + deltaFrames / 24);
    Object.values(videoRefs.current).forEach((el) => {
      if (!el) return;
      el.pause();
      el.currentTime = next;
    });
    setScrubTime(next);
  };

  const applyPlaybackSpeed = (spd: 0.5 | 1 | 1.5) => {
    setPlaybackSpeed(spd);
    Object.values(videoRefs.current).forEach((el) => {
      if (el) el.playbackRate = spd;
    });
  };

  const handleSaveVariantNote = async (variantId: string) => {
    if (!activeShowdown) return;
    const updated: ShowdownRun = {
      ...activeShowdown,
      variants: activeShowdown.variants.map((v) =>
        v.id === variantId ? { ...v, notes: noteDraft.trim() || v.notes } : v
      ),
    };
    setShowdowns((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setEditingNoteId(null);
    await fetch("/api/showdowns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save", projectId, run: updated }),
    });
  };

  const handleDeleteCustomRun = async (runId: string) => {
    setBusy("delete_showdown");
    setErr(null);
    try {
      const res = await fetch("/api/showdowns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", projectId, runId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Delete failed");
      setShowdowns(data.showdowns || []);
      if (data.showdowns?.[0]?.id) setSelectedShowdownId(data.showdowns[0].id);
      setMsg("Removed custom Showdown run.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setBusy(null);
    }
  };

  const handleSyncWindows = useCallback(
    async (silent = false) => {
      if (!silent) {
        setBusy("sync_windows");
        setMsg(null);
        setErr(null);
      }
      try {
        const res = await fetch("/api/showdowns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "sync_windows", projectId }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          if (!silent) throw new Error(data.error || "Windows RTX 3090 sync failed");
          return;
        }
        if (Array.isArray(data.showdowns)) setShowdowns(data.showdowns);
        if (data.rtxSync) {
          const s = data.rtxSync as RtxSyncSummary;
          setRtxSync((prev) => {
            if (s.masterReady && !prev?.masterReady) {
              setMsg("Windows RTX 3090 60s Master synced & assembled! Ready to compare side-by-side.");
            } else if (!silent) {
              setMsg(
                `Windows RTX 3090 sync: ${s.synced}/${s.total} shots synced locally` +
                  (s.claimed ? ` · ${s.claimed} rendering now` : "") +
                  (s.queued ? ` · ${s.queued} queued` : "") +
                  (s.failed ? ` · ${s.failed} failed` : "")
              );
            }
            return s;
          });
        }
      } catch (e) {
        if (!silent) setErr(e instanceof Error ? e.message : "Windows RTX 3090 sync failed");
      } finally {
        if (!silent) setBusy(null);
      }
    },
    [projectId]
  );

  // Live background sync while Windows RTX 3090 is actively rendering 60s shots
  useEffect(() => {
    if (!autoSync || !rtxSync || rtxSync.masterReady || !rtxSync.hasDispatchedJobs) return;
    const id = window.setInterval(() => {
      handleSyncWindows(true);
    }, 20_000);
    return () => window.clearInterval(id);
  }, [autoSync, rtxSync, handleSyncWindows]);

  const handleSendToEditor = async (v: ShowdownVariant) => {
    if (!v.videoPath) return;
    const epId = selectedEpisodeId || bundle.episodes[0]?.id;
    if (!epId) {
      onNavigateStage("timeline");
      return;
    }
    setBusy(`editor_${v.id}`);
    setErr(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/timeline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import_video",
          episodeId: epId,
          videoPath: v.videoPath,
          clipName: v.label,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not import into Video Editor");
      if (data.project && onBundleUpdate) onBundleUpdate(data);
      onNavigateStage("timeline");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Import to Video Editor failed");
    } finally {
      setBusy(null);
    }
  };

  const handleCreateCustomShowdown = async () => {
    const valid = pickedPaths.filter(Boolean);
    if (!newTitle.trim() || valid.length < 2) {
      setErr("Enter a title and choose at least 2 rendered videos to compare.");
      return;
    }
    setBusy("create_showdown");
    setErr(null);
    try {
      const runId = `showdown-custom-${Date.now()}`;
      const run: ShowdownRun = {
        id: runId,
        title: newTitle.trim(),
        sceneSlug: "custom",
        description:
          newDesc.trim() || "Custom side-by-side comparison created in Showdown Lab.",
        variants: valid.map((relPath, idx) => {
          const meta = availableVideos.find((av) => av.relPath === relPath);
          const fileName = relPath.split("/").pop() || relPath;
          return {
            id: `v_${idx + 1}`,
            label: `Variant ${String.fromCharCode(65 + idx)} · ${fileName}`,
            workflow: meta?.label || relPath,
            engine: relPath.includes("rtx3090")
              ? "NVIDIA RTX 3090"
              : relPath.includes("mac")
                ? "Apple M5 Max MLX"
                : "MovieTime Render",
            controlMode: "Side-by-Side Comparison",
            videoPath: relPath,
            notes: `Added from ${relPath}`,
            score: 8,
          };
        }),
        createdAt: new Date().toISOString(),
      };
      const res = await fetch("/api/showdowns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save", projectId, run }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not save Showdown");
      setShowdowns(data.showdowns || showdowns);
      setSelectedShowdownId(runId);
      setNewOpen(false);
      setNewTitle("");
      setNewDesc("");
      setPickedPaths(["", "", "", ""]);
      setMsg(`Created new Showdown "${run.title}"!`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to create Showdown");
    } finally {
      setBusy(null);
    }
  };

  const handleScoreOrPromote = async (variantId: string, newScore?: number, setWinner = false) => {
    if (!activeShowdown) return;
    const updated: ShowdownRun = {
      ...activeShowdown,
      winnerVariantId: setWinner ? variantId : activeShowdown.winnerVariantId,
      variants: activeShowdown.variants.map((v) =>
        v.id === variantId && newScore !== undefined ? { ...v, score: newScore } : v
      ),
    };
    setShowdowns((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    await fetch("/api/showdowns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save", projectId, run: updated }),
    });
    if (setWinner) {
      const wv = updated.variants.find((v) => v.id === variantId);
      setMsg(`Promoted "${wv?.label}" as Showdown Winner!`);
    }
  };

  const handleSaveWinnerAsPreset = async (v: ShowdownVariant) => {
    setBusy(`preset_${v.id}`);
    setMsg(null);
    try {
      const isRtx = v.engine.toLowerCase().includes("3090") || v.engine.toLowerCase().includes("cuda");
      const res = await fetch("/api/workflow-presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          preset: {
            name: `Winner · ${v.label}`,
            tagline: `${v.workflow} (${v.controlMode})`,
            useCppMotionGuide: true,
            useComfyUiPro: v.engine.toLowerCase().includes("comfy"),
            targetEngine: isRtx ? "rtx3090_ltx" : "local_mlx_ltx23",
            productionFormat: "feature_movie_scene",
            defaultDurationSec: activeShowdown?.sceneSlug.includes("60s") ? 60 : 20,
            captionStyle: "tolkien_gold",
            negativePrompt: "wings, blurry, morphing, extra limbs, text, watermark",
            cfg: 3.5,
            controlWeight: v.controlMode.includes("0.70") ? 0.7 : 0.85,
          },
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setMsg(`Saved "${data.preset.name}" to Reusable Studio Presets (ready inside the Wizard)!`);
      }
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-24 text-xs text-[#8A877E]">
        <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
        Loading Side-by-Side Showdown Lab...
      </div>
    );
  }

  const visibleVariants = activeShowdown
    ? layout === "focus"
      ? activeShowdown.variants.filter((v) => v.id === focusVariantId).slice(0, 1)
      : activeShowdown.variants
    : [];

  const gridClass =
    layout === "focus"
      ? "grid grid-cols-1 gap-4"
      : layout === "4up"
        ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5"
        : "grid grid-cols-1 lg:grid-cols-2 gap-4";

  return (
    <div className="space-y-4 text-[#161614]">
      {/* Showdown Header & Controls */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#C84B31]">
              <FlaskConical className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">Compare &amp; Launch · Showdown</span>
              {rtxSync && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold normal-case tracking-normal ${
                    rtxSync.masterReady
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55]"
                  }`}
                >
                  {rtxSync.masterReady
                    ? "RTX 3090 60s Master Synced"
                    : `RTX 3090: ${rtxSync.synced}/${rtxSync.total} synced${
                        rtxSync.claimed ? ` · ${rtxSync.claimed} rendering` : ""
                      }`}
                </span>
              )}
              {activeShowdown && (
                <span className="rounded-full border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-[#161614]">
                  {activeShowdown.variants.filter((v) => Boolean(v.videoPath)).length}/
                  {activeShowdown.variants.length} Ready
                  {activeShowdown.winnerVariantId
                    ? ` · Winner: ${
                        activeShowdown.variants.find((v) => v.id === activeShowdown.winnerVariantId)
                          ?.label.split("·")[0]
                          .trim() || "Selected"
                      }`
                    : ""}
                </span>
              )}
            </div>
            <h2 className="font-editorial text-2xl font-normal text-[#161614]">
              Side-by-Side Model &amp; Workflow Showdown
            </h2>
            {activeShowdown && (
              <p className="max-w-3xl text-xs leading-relaxed text-[#5E5C55]">
                {activeShowdown.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSyncWindows(false)}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#C84B31] disabled:opacity-50"
              title="Pull completed Windows RTX 3090 shots from Cloud Studio R2 and auto-assemble the 60s master"
            >
              {busy === "sync_windows" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudDownload className="h-3.5 w-3.5" />
              )}
              Sync Windows RTX 3090
            </button>
            {rtxSync && !rtxSync.masterReady && rtxSync.hasDispatchedJobs && (
              <button
                type="button"
                onClick={() => setAutoSync((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  autoSync
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55]"
                }`}
                title="Automatically pull completed RTX 3090 shots every 20s"
              >
                Auto-Sync {autoSync ? "ON" : "OFF"}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setPickedPaths([
                  availableVideos[0]?.relPath || "",
                  availableVideos[1]?.relPath || "",
                  "",
                  "",
                ]);
                setNewOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
              title="Create a custom side-by-side comparison from any rendered project MP4s"
            >
              <Plus className="h-3.5 w-3.5 text-[#C84B31]" /> New Showdown
            </button>
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button
              type="button"
              onClick={() => onNavigateStage("motion_guide")}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
              title="Open C++ 3D Motion Guide Backend Workflow"
            >
              <Box className="h-3.5 w-3.5 text-[#C84B31]" /> C++ 3D
            </button>
            <button
              type="button"
              onClick={() => onNavigateStage("comfyui")}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
              title="Open ComfyUI Pro Backend Workflow"
            >
              <GitBranch className="h-3.5 w-3.5 text-[#C84B31]" /> ComfyUI Pro
            </button>
            <button
              type="button"
              onClick={() => onNavigateStage("cinema_studio")}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
              title="Open Cinema Studio & Reverse-Engineer Video"
            >
              <Aperture className="h-3.5 w-3.5 text-[#C84B31]" /> Cinema Studio
            </button>
          </div>
        </div>

        {/* Visual Showdown Showcase Strip */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-[#FAF9F5]">
            <StudioVisualMedia
              r2Key={STUDIO_PLACES[1]?.r2Key}
              videoR2Key={STUDIO_PLACES[1]?.videoR2Key}
              motionClass="mt-anim-push"
              hudKind="split"
              hudBadge="SPLIT WIPE"
              heightClass="h-24"
              alt="Split Wipe Comparison"
            />
            <div className="px-3 py-2">
              <div className="text-xs font-semibold text-[#161614]">Split-Wipe Curtain Compare</div>
              <div className="text-[11px] text-[#5E5C55]">Drag curtain slider across A/B outputs frame-by-frame.</div>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-[#FAF9F5]">
            <StudioVisualMedia
              r2Key={STUDIO_PLACES[3]?.r2Key}
              videoR2Key={STUDIO_PLACES[3]?.videoR2Key}
              motionClass="mt-anim-orbit"
              hudBadge="MAC VS RTX"
              heightClass="h-24"
              alt="Dual-GPU Bake-Off"
            />
            <div className="px-3 py-2">
              <div className="text-xs font-semibold text-[#161614]">Dual-GPU 60s Master Bake-Off</div>
              <div className="text-[11px] text-[#5E5C55]">Mac M5 Max (MLX Q4) vs Windows RTX 3090 (ComfyUI).</div>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-[#FAF9F5]">
            <StudioVisualMedia
              r2Key={STUDIO_PLACES[2]?.r2Key}
              videoR2Key={STUDIO_PLACES[2]?.videoR2Key}
              motionClass="mt-anim-ember"
              hudBadge="CROWN PRESET"
              heightClass="h-24"
              alt="Promote Winning Workflow"
            />
            <div className="px-3 py-2">
              <div className="text-xs font-semibold text-[#161614]">Promote Winner to Presets</div>
              <div className="text-[11px] text-[#5E5C55]">Score visuals, motion &amp; foley directly into Wizard recipes.</div>
            </div>
          </div>
        </div>

        {/* Run Selector + Synchronized Transport + Layout Bar */}
        {activeShowdown && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E2DA] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="showdown-run-select"
                className="text-[11px] font-semibold uppercase tracking-wide text-[#5E5C55]"
              >
                Showdown Run:
              </label>
              <select
                id="showdown-run-select"
                value={activeShowdown.id}
                onChange={(e) => setSelectedShowdownId(e.target.value)}
                className="min-w-[280px] max-w-[460px] rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-1.5 text-xs font-semibold text-[#161614] focus:border-[#161614] focus:outline-none"
              >
              {showdowns.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
              {activeShowdown.id.startsWith("showdown-custom-") && (
                <button
                  type="button"
                  onClick={() => handleDeleteCustomRun(activeShowdown.id)}
                  disabled={Boolean(busy)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1.5 text-[11px] font-medium text-[#9E2A1C] hover:border-[#9E2A1C]"
                  title="Delete custom Showdown run"
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Synchronized Transport + Frame Step + Speed */}
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-1">
                <button
                  type="button"
                  onClick={() => syncControlAllVideos("play")}
                  className="inline-flex items-center gap-1 rounded-md bg-[#C84B31] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#b03e26]"
                >
                  <Play className="h-3.5 w-3.5" /> Play All Synced
                </button>
                <button
                  type="button"
                  onClick={() => syncControlAllVideos("pause")}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#161614] hover:bg-white"
                >
                  <Pause className="h-3.5 w-3.5" /> Pause
                </button>
                <button
                  type="button"
                  onClick={() => syncControlAllVideos("restart")}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#161614] hover:bg-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restart
                </button>
                <button
                  type="button"
                  onClick={() => stepAllFrames(-1)}
                  title="Step backward 1 frame (24fps)"
                  className="rounded-md border border-[#E5E2DA] bg-white px-2 py-1 font-mono text-[10px] font-semibold text-[#161614] hover:border-[#161614]"
                >
                  <ChevronLeft className="inline h-3 w-3" />1f
                </button>
                <button
                  type="button"
                  onClick={() => stepAllFrames(1)}
                  title="Step forward 1 frame (24fps)"
                  className="rounded-md border border-[#E5E2DA] bg-white px-2 py-1 font-mono text-[10px] font-semibold text-[#161614] hover:border-[#161614]"
                >
                  +1f<ChevronRight className="inline h-3 w-3" />
                </button>
                {([0.5, 1, 1.5] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => applyPlaybackSpeed(spd)}
                    className={`rounded px-1.5 py-1 font-mono text-[10px] font-semibold ${
                      playbackSpeed === spd
                        ? "bg-[#161614] text-white"
                        : "text-[#5E5C55] hover:bg-white"
                    }`}
                  >
                    {spd}×
                  </button>
                ))}
              </div>

              {/* Grid Mode Switcher */}
              <div className="flex items-center gap-0.5 rounded-lg border border-[#E5E2DA] bg-[#EFECE6] p-0.5 text-xs">
                {(
                  [
                    ["2up", "2-Up", Columns2],
                    ["4up", "4-Up", LayoutGrid],
                    ["focus", "Focus", Square],
                    ["wipe", "A/B Wipe", SlidersHorizontal],
                  ] as const
                ).map(([mode, lbl, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setLayout(mode)}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                      layout === mode
                        ? "bg-white text-[#161614] shadow-2xs"
                        : "text-[#5E5C55] hover:text-[#161614]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Master Synchronized Scrub Bar */}
        {activeShowdown && scrubDuration > 0 && (
          <div className="mt-3 flex items-center gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs">
            <span className="font-mono text-[11px] font-semibold text-[#161614]">
              SYNC SCRUB
            </span>
            <input
              type="range"
              aria-label="Synchronized Showdown Master Scrubber"
              min={0}
              max={scrubDuration}
              step={1 / 24}
              value={Math.min(scrubTime, scrubDuration)}
              onChange={(e) => seekAllVideos(Number(e.target.value))}
              className="flex-1 accent-[#C84B31]"
            />
            <span className="font-mono text-[11px] text-[#5E5C55]">
              {fmtTime(scrubTime)} / {fmtTime(scrubDuration)}
            </span>
          </div>
        )}
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{msg}</span>
        </div>
      )}

      {err && (
        <div className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-4 py-2.5 text-xs font-medium text-[#9E2A1C]">
          {err}
        </div>
      )}

      {/* Focus Mode Selector Strip */}
      {activeShowdown && layout === "focus" && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E5E2DA] bg-white px-4 py-2.5">
          <span className="mr-1 text-[11px] font-semibold uppercase text-[#5E5C55]">
            Focus Variant:
          </span>
          {activeShowdown.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setFocusVariantId(v.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                focusVariantId === v.id
                  ? "bg-[#161614] text-white"
                  : "border border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55] hover:text-[#161614]"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}

      {/* Interactive A/B Wipe Comparator Mode */}
      {activeShowdown && layout === "wipe" && (
        (() => {
          const withVids = activeShowdown.variants.filter((v) => Boolean(v.videoPath));
          const leftVar = withVids.find((v) => v.id === wipeLeftId) || withVids[0];
          const rightVar = withVids.find((v) => v.id === wipeRightId) || withVids[1] || withVids[0];
          const leftSrc = mediaUrl(leftVar?.videoPath);
          const rightSrc = mediaUrl(rightVar?.videoPath);
          return (
            <div className="rounded-xl border border-[#E5E2DA] bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label htmlFor="wipe-left-sel" className="font-semibold text-[#5E5C55]">Left (A):</label>
                  <select
                    id="wipe-left-sel"
                    value={leftVar?.id || ""}
                    onChange={(e) => setWipeLeftId(e.target.value)}
                    className="max-w-[240px] truncate rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1 font-semibold text-[#161614]"
                  >
                    {withVids.map((v) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </select>
                  <label htmlFor="wipe-right-sel" className="ml-2 font-semibold text-[#5E5C55]">Right (B):</label>
                  <select
                    id="wipe-right-sel"
                    value={rightVar?.id || ""}
                    onChange={(e) => setWipeRightId(e.target.value)}
                    className="max-w-[240px] truncate rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1 font-semibold text-[#161614]"
                  >
                    {withVids.map((v) => (
                      <option key={v.id} value={v.id}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-[#5E5C55]">Split {wipePct}%</span>
                  <input
                    type="range"
                    aria-label="A/B wipe split position"
                    min={0}
                    max={100}
                    value={wipePct}
                    onChange={(e) => setWipePct(Number(e.target.value))}
                    className="w-36 accent-[#C84B31]"
                  />
                </div>
              </div>
              {leftSrc && rightSrc ? (
                <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-[#E5E2DA] bg-black">
                  <video
                    ref={(el) => {
                      videoRefs.current["wipe_right"] = el;
                    }}
                    src={rightSrc}
                    muted
                    loop
                    playsInline
                    className="absolute inset-0 h-full w-full object-contain"
                  />
                  <video
                    ref={(el) => {
                      videoRefs.current["wipe_left"] = el;
                    }}
                    src={leftSrc}
                    muted={unmutedVariantId !== leftVar?.id}
                    loop
                    playsInline
                    onLoadedMetadata={(e) => setScrubDuration(e.currentTarget.duration || 0)}
                    onTimeUpdate={(e) => setScrubTime(e.currentTarget.currentTime)}
                    style={{ clipPath: `inset(0 ${100 - wipePct}% 0 0)` }}
                    className="absolute inset-0 h-full w-full object-contain"
                  />
                  <div
                    style={{ left: `${wipePct}%` }}
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#C84B31] shadow"
                  />
                  <div className="pointer-events-none absolute left-3 top-3 rounded bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                    {leftVar?.label}
                  </div>
                  <div className="pointer-events-none absolute right-3 top-3 rounded bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                    {rightVar?.label}
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-[#8A877E]">
                  Need at least 2 rendered videos in this Showdown run for A/B Wipe.
                </div>
              )}
            </div>
          );
        })()
      )}

      {/* Side-by-Side Comparison Grid */}
      {activeShowdown && layout !== "wipe" && (
        <div className={gridClass}>
          {visibleVariants.map((v) => {
            const isWinner = activeShowdown.winnerVariantId === v.id;
            const isAudioLive = unmutedVariantId === v.id;
            const src = mediaUrl(v.videoPath);
            return (
              <article
                key={v.id}
                className={`flex flex-col justify-between space-y-3 rounded-xl border bg-white p-4 transition ${
                  isWinner
                    ? "border-emerald-500 ring-2 ring-emerald-500/20"
                    : "border-[#E5E2DA]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#161614]">
                      <span>{v.label}</span>
                      {isWinner && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <Trophy className="h-3 w-3" /> WINNER
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#5E5C55]">{v.workflow}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#C84B31]">
                      {v.engine} · {v.controlMode}
                    </div>
                  </div>

                  {src && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setUnmutedVariantId(isAudioLive ? "" : v.id)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                          isAudioLive
                            ? "border-[#C84B31] bg-[#FDF6F4] text-[#C84B31]"
                            : "border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55] hover:text-[#161614]"
                        }`}
                        title={
                          isAudioLive
                            ? "Audio active for this variant (click to mute)"
                            : "Solo this variant's audio track"
                        }
                      >
                        {isAudioLive ? (
                          <Volume2 className="h-3.5 w-3.5" />
                        ) : (
                          <VolumeX className="h-3.5 w-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {isAudioLive ? "Audio Live" : "Audio"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreview({ src, title: v.label })}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
                        title="Open fullscreen lightbox preview"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {src ? (
                  <video
                    ref={(el) => {
                      videoRefs.current[v.id] = el;
                    }}
                    src={src}
                    controls
                    muted={!isAudioLive}
                    loop
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > scrubDuration) setScrubDuration(d);
                    }}
                    onTimeUpdate={(e) => {
                      if (isAudioLive || v.id === activeShowdown.variants[0]?.id) {
                        setScrubTime(e.currentTarget.currentTime);
                      }
                    }}
                    preload="metadata"
                    className="aspect-video w-full rounded-lg border border-[#E5E2DA] bg-[#0B0C0E]"
                  />
                ) : (
                  <div className="flex aspect-video flex-col items-center justify-center gap-2.5 rounded-lg border border-dashed border-[#E5E2DA] bg-[#FAF9F5] px-5 text-center">
                    <div className="text-xs font-semibold text-[#161614]">
                      {v.id === "s60-win-rtx3090"
                        ? `Windows RTX 3090 Rendering in Cloud Fleet (${rtxSync?.synced || 0}/${rtxSync?.total || 15} shots synced)`
                        : "Waiting for variant render output..."}
                    </div>
                    <p className="max-w-sm text-[11px] text-[#5E5C55]">
                      {v.id === "s60-win-rtx3090"
                        ? "Your RTX 3090 desktop claims queued shots automatically. Click Sync below to pull finished clips from Cloud R2 and assemble the 60s master."
                        : "Once this workflow finishes rendering, click Refresh above to inspect side-by-side."}
                    </p>
                    {v.id === "s60-win-rtx3090" && (
                      <button
                        type="button"
                        onClick={() => handleSyncWindows(false)}
                        disabled={Boolean(busy)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#C84B31] disabled:opacity-50"
                      >
                        {busy === "sync_windows" ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <CloudDownload className="h-3 w-3" />
                        )}
                        Check &amp; Sync Windows RTX 3090
                      </button>
                    )}
                  </div>
                )}

                {editingNoteId === v.id ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      aria-label={`QA note for ${v.label}`}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      className="flex-1 rounded border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1 text-[11px] text-[#161614]"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveVariantNote(v.id)}
                      className="rounded bg-[#161614] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#C84B31]"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingNoteId(null)}
                      className="rounded border border-[#E5E2DA] px-2 py-1 text-[10px] text-[#5E5C55]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] leading-relaxed text-[#5E5C55]">{v.notes}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(v.id);
                        setNoteDraft(v.notes);
                      }}
                      title="Edit QA note"
                      aria-label={`Edit note for ${v.label}`}
                      className="shrink-0 rounded p-1 text-[#8A877E] hover:bg-[#FAF9F5] hover:text-[#161614]"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E2DA] pt-2.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[#5E5C55]">Score:</span>
                    <strong className="font-mono text-[#161614]">{v.score}/10</strong>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={v.score}
                      aria-label={`Score for ${v.label}`}
                      onChange={(e) => handleScoreOrPromote(v.id, Number(e.target.value), false)}
                      className="w-20 accent-[#C84B31]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleScoreOrPromote(v.id, undefined, true)}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                        isWinner
                          ? "bg-emerald-600 text-white"
                          : "bg-[#C84B31] text-white hover:bg-[#b03e26]"
                      }`}
                    >
                      <Trophy className="h-3 w-3" />
                      {isWinner ? "Winner" : "Promote Winner"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveWinnerAsPreset(v)}
                      disabled={Boolean(busy)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#161614] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-50"
                      title="Save this workflow as a reusable Studio Preset"
                    >
                      {busy === `preset_${v.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <BookmarkPlus className="h-3 w-3" />
                      )}
                      Save Preset
                    </button>
                    {v.videoPath && (
                      <>
                        {onInspectVideo && (
                          <button
                            type="button"
                            onClick={() => onInspectVideo(v.videoPath!)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#C84B31] hover:text-[#C84B31]"
                            title="Open AI Director & 6-Frame Video Vision QA for this clip"
                          >
                            <Eye className="h-3 w-3" /> AI Vision
                          </button>
                        )}
                        <a
                          href={mediaUrl(v.videoPath) || "#"}
                          download
                          className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
                          title="Download rendered MP4"
                        >
                          <Download className="h-3 w-3" /> MP4
                        </a>
                        <button
                          type="button"
                          onClick={() => handleSendToEditor(v)}
                          disabled={Boolean(busy)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614] disabled:opacity-50"
                          title="Import this rendered video clip directly onto Track V1 in the CapCut Video Editor"
                        >
                          {busy === `editor_${v.id}` ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Scissors className="h-3 w-3 text-[#C84B31]" />
                          )}
                          Send to Editor
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {newOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          onClick={() => setNewOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Create Custom Showdown"
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E5E2DA] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E2DA] bg-[#FAF9F5] px-5 py-3.5">
              <div className="text-sm font-semibold text-[#161614]">
                Create Custom Side-by-Side Showdown
              </div>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                aria-label="Close dialog"
                className="rounded-md p-1 text-[#5E5C55] hover:bg-[#EFECE6] hover:text-[#161614]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <div>
                <label htmlFor="new-sd-title" className="block font-semibold text-[#5E5C55]">
                  Showdown Title
                </label>
                <input
                  id="new-sd-title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Nargothrond Gate · 60s Mac vs. RTX 3090"
                  className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-[#161614]"
                />
              </div>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="new-sd-desc" className="block font-semibold text-[#5E5C55]">
                    Comparison Notes / Prompt Brief (Optional)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Prompt AI engine"
                      value={draftLlmBackend}
                      onChange={(e) =>
                        setDraftLlmBackend(e.target.value as "codex" | "deepseek" | "deepseek_r1")
                      }
                      className="rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2 py-1 text-[11px] text-[#161614]"
                    >
                      <option value="codex">Codex</option>
                      <option value="deepseek">DeepSeek V3</option>
                      <option value="deepseek_r1">DeepSeek R1</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleDraftShowdownIdea}
                      disabled={draftingPrompt}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#161614] hover:border-[#C84B31] disabled:opacity-50"
                    >
                      {draftingPrompt ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3 text-[#C84B31]" />
                      )}
                      AI Draft Brief
                    </button>
                  </div>
                </div>
                <textarea
                  id="new-sd-desc"
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="What models, prompts, or motion rigs are you comparing?"
                  className="mt-1 w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-[#161614]"
                />
              </div>
              <div className="space-y-2 pt-1">
                <div className="font-semibold text-[#5E5C55]">
                  Pick 2–4 Rendered Videos ({availableVideos.length} found)
                </div>
                {[0, 1, 2, 3].map((slot) => (
                  <div key={slot} className="flex items-center gap-2">
                    <label
                      htmlFor={`sd-slot-${slot}`}
                      className="w-20 shrink-0 font-mono text-[11px] text-[#5E5C55]"
                    >
                      Variant {String.fromCharCode(65 + slot)}
                    </label>
                    <select
                      id={`sd-slot-${slot}`}
                      value={pickedPaths[slot] || ""}
                      onChange={(e) =>
                        setPickedPaths((prev) =>
                          prev.map((p, i) => (i === slot ? e.target.value : p))
                        )
                      }
                      className="flex-1 truncate rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#161614]"
                    >
                      <option value="">
                        {slot < 2 ? "Select video..." : "Optional slot..."}
                      </option>
                      {availableVideos.map((av) => (
                        <option key={av.relPath} value={av.relPath}>
                          {av.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#E5E2DA] bg-[#FAF9F5] px-5 py-3">
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateCustomShowdown}
                disabled={Boolean(busy)}
                className="rounded-md bg-[#C84B31] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26] disabled:opacity-50"
              >
                Create Showdown
              </button>
            </div>
          </div>
        </div>
      )}

      <MediaPreviewModal
        open={Boolean(preview)}
        src={preview?.src}
        title={preview?.title}
        kind="video"
        onClose={() => setPreview(null)}
      />
    </div>
  );
}
