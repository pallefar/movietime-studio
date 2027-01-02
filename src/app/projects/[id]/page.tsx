"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Aperture,
  ArrowLeft,
  BookOpen,
  Bot,
  Box,
  Camera,
  ChevronRight,
  Clapperboard,
  Compass,
  Cpu,
  Film,
  Flame,
  GitBranch,
  Globe,
  Gauge,
  Layers,
  LayoutGrid,
  FlaskConical,
  Loader2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  RefreshCw,
  Scissors,
  Search,
  Sparkles,
  Microscope,
  Palette,
  PersonStanding,
  TrendingUp,
  Trophy,
  Users,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { ProviderSettingsModal } from "@/components/settings/ProviderSettingsModal";
import { AiAssistantSidebar } from "@/components/ui/AiAssistantSidebar";
import { ColabBadge } from "@/components/ui/ColabBadge";
import { GpuWorkersBadge } from "@/components/ui/GpuWorkersBadge";
import { StudioUpdateButton } from "@/components/ui/StudioUpdateButton";
import { GenerationQueueBanner } from "@/components/ui/GenerationQueueBanner";
import { ImageLightbox } from "@/components/ui/ImageLightbox";
import { MovieTimeCrest, ThemeToggle } from "@/components/ui/StudioBrand";
import { StudioCommandPalette } from "@/components/ui/StudioCommandPalette";
import { WorkflowWizardModal } from "@/components/ui/WorkflowWizardModal";
import { BookIngestStage } from "@/components/stages/BookIngestStage";
import { CinemaStudioStage } from "@/components/stages/CinemaStudioStage";
import { ComfyWorkflowStage } from "@/components/stages/ComfyWorkflowStage";
import { ContinuityBibleStage } from "@/components/stages/ContinuityBibleStage";
import { ExplainerStudioStage } from "@/components/stages/ExplainerStudioStage";
import { HelpCoachStage } from "@/components/stages/HelpCoachStage";
import { LocalGeneratorStage } from "@/components/stages/LocalGeneratorStage";
import { LoraManagerStage } from "@/components/stages/LoraManagerStage";
import { MotionGuideStage } from "@/components/stages/MotionGuideStage";
import { ProductionBoardStage } from "@/components/stages/ProductionBoardStage";
import { ShotLabStage } from "@/components/stages/ShotLabStage";
import { ProductionQueueStage } from "@/components/stages/ProductionQueueStage";
import { ReleaseHubStage } from "@/components/stages/ReleaseHubStage";
import { SeriesBibleStage } from "@/components/stages/SeriesBibleStage";
import { ShowdownStage } from "@/components/stages/ShowdownStage";
import { StoryboardStage } from "@/components/stages/StoryboardStage";
import { TimelineEditorStage } from "@/components/stages/TimelineEditorStage";
import { Characters3dStage } from "@/components/stages/Characters3dStage";
import { VideoStylesStage } from "@/components/stages/VideoStylesStage";
import { TrendLabStage } from "@/components/stages/TrendLabStage";
import { ViralTrendsStage } from "@/components/stages/ViralTrendsStage";
import type {
  CharacterAsset,
  Episode,
  LocationAsset,
  Project,
  ProjectBundle,
  PropAsset,
  Shot,
  StudioStage,
  TimelineState,
} from "@/lib/types";

interface NavItemMeta {
  id: StudioStage;
  label: string;
  icon: typeof BookOpen;
  isBackend?: boolean;
  highlight?: boolean;
}

const VALID_STAGES = new Set<StudioStage>([
  "ingest",
  "bible",
  "continuity",
  "generator",
  "storyboard",
  "board",
  "shot_lab",
  "characters_3d",
  "production",
  "timeline",
  "cinema_studio",
  "trends",
  "trend_lab",
  "video_styles",
  "showdown",
  "release",
  "explainers",
  "motion_guide",
  "comfyui",
  "lora_manager",
  "help_coach",
]);

const PRIMARY_NAV_GROUPS: Array<{ title: string; items: NavItemMeta[] }> = [
  {
    title: "Story & Pre-Prod",
    items: [
      { id: "ingest", label: "Manuscript", icon: BookOpen },
      { id: "bible", label: "Series Bible", icon: Film },
      { id: "continuity", label: "Cast & Continuity", icon: Users },
      { id: "storyboard", label: "Storyboard", icon: Camera },
      { id: "board", label: "Production Board", icon: LayoutGrid },
      { id: "shot_lab", label: "Shot Lab", icon: FlaskConical },
      { id: "characters_3d", label: "3D Characters", icon: PersonStanding },
    ],
  },
  {
    title: "Direct & Edit",
    items: [
      { id: "help_coach", label: "Help Coach", icon: Sparkles, highlight: true },
      { id: "production", label: "Production", icon: Clapperboard },
      { id: "timeline", label: "Video Editor", icon: Scissors },
      { id: "cinema_studio", label: "Cinema Studio", icon: Aperture },
      { id: "trend_lab", label: "Trend Lab", icon: Microscope },
      { id: "video_styles", label: "Video Styles", icon: Palette },
      { id: "trends", label: "Viral Trends", icon: TrendingUp },
      { id: "explainers", label: "Explainers & Shorts", icon: Flame },
    ],
  },
  {
    title: "Compare & Launch",
    items: [
      { id: "showdown", label: "Showdown", icon: Trophy, highlight: true },
      { id: "release", label: "Release Hub", icon: Globe },
    ],
  },
];

const BACKEND_WORKFLOW_GROUP: { title: string; items: NavItemMeta[] } = {
  title: "Backend Workflows",
  items: [
    { id: "motion_guide", label: "C++ 3D Motion", icon: Box, isBackend: true },
    { id: "comfyui", label: "ComfyUI Pro", icon: GitBranch, isBackend: true },
    { id: "lora_manager", label: "Models & LoRAs", icon: Layers, isBackend: true },
    { id: "generator", label: "Local & Fleet Gen", icon: Cpu, isBackend: true },
  ],
};

export default function ProjectStudioPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = params.id;

  const [bundle, setBundle] = useState<ProjectBundle | null>(null);
  const [activeStage, setActiveStage] = useState<StudioStage>("ingest");
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string>("");
  const [focusedCharacterId, setFocusedCharacterId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInspectMedia, setAiInspectMedia] = useState<string | null>(null);
  const [preferredFilmSlug, setPreferredFilmSlug] = useState<string | null>(null);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const stageInitializedRef = useRef(false);

  // Restore rail collapse preference client-side only
  useEffect(() => {
    try {
      if (localStorage.getItem("movietime_rail_collapsed") === "1") {
        setRailCollapsed(true);
      }
    } catch {}
  }, []);

  const toggleRail = () => {
    setRailCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("movietime_rail_collapsed", next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const navigateStage = useCallback(
    (next: StudioStage) => {
      setActiveStage(next);
      setMobileNavOpen(false);
      try {
        localStorage.setItem(`movietime_stage_${projectId}`, next);
        const url = new URL(window.location.href);
        url.searchParams.set("stage", next);
        window.history.replaceState({}, "", url.toString());
      } catch {}
    },
    [projectId]
  );

  // Global Cmd+K / Ctrl+K shortcut for Quick Jump Command Palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Alt+1..4 workspace shortcuts, Alt+5 opens Fleet & Sync dashboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === "Digit1" || e.key === "1") {
        e.preventDefault();
        navigateStage("ingest");
      } else if (e.code === "Digit2" || e.key === "2") {
        e.preventDefault();
        navigateStage("storyboard");
      } else if (e.code === "Digit3" || e.key === "3") {
        e.preventDefault();
        navigateStage("timeline");
      } else if (e.code === "Digit4" || e.key === "4") {
        e.preventDefault();
        navigateStage("release");
      } else if (e.code === "Digit5" || e.key === "5") {
        e.preventDefault();
        window.open("/fleet", "_blank", "noopener,noreferrer");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigateStage]);

  const loadedEpisodesRef = useRef<Set<string>>(new Set());
  const manuscriptLoadedRef = useRef(false);

  const loadBundle = useCallback(
    async (opts?: { episodeId?: string; includeManuscript?: boolean }) => {
      const sp = new URLSearchParams({ slim: "1" });
      if (opts?.episodeId) sp.set("episodeId", opts.episodeId);
      if (opts?.includeManuscript || activeStage === "ingest") {
        sp.set("includeManuscript", "1");
      }
      const res = await fetch(`/api/projects/${projectId}?${sp.toString()}`);
      if (!res.ok) {
        setError("Project not found.");
        return;
      }
      const data = (await res.json()) as ProjectBundle;
      setBundle(data);
      const nextEp = opts?.episodeId || data.episodes[0]?.id || "";
      if (nextEp) {
        loadedEpisodesRef.current = new Set([nextEp]);
      } else {
        loadedEpisodesRef.current.clear();
      }
      if (sp.get("includeManuscript") === "1") {
        manuscriptLoadedRef.current = true;
      } else {
        manuscriptLoadedRef.current = data.chapters.some((c) => Boolean(c.content));
      }

      // Initialize active stage strictly once so clicking Sync preserves user's current stage
      if (!stageInitializedRef.current) {
        stageInitializedRef.current = true;
        let resolved: StudioStage = data.project.stage || "ingest";
        try {
          const qp = new URLSearchParams(window.location.search).get("stage") as StudioStage | null;
          const saved = localStorage.getItem(`movietime_stage_${projectId}`) as StudioStage | null;
          if (qp && VALID_STAGES.has(qp)) resolved = qp;
          else if (saved && VALID_STAGES.has(saved)) resolved = saved;
        } catch {}
        setActiveStage(resolved);
      }

      const linked = new URLSearchParams(window.location.search).get("episode");
      const firstEpisode = data.episodes.find((e) => e.id === linked) || data.episodes[0];
      if (firstEpisode) setSelectedEpisodeId((prev) => prev || firstEpisode.id);
    },
    [projectId, activeStage]
  );

  useEffect(() => {
    loadBundle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const hydrateEpisodeSlice = useCallback(
    async (epId: string) => {
      if (!epId || loadedEpisodesRef.current.has(epId)) return;
      loadedEpisodesRef.current.add(epId);
      try {
        const res = await fetch(
          `/api/projects/${projectId}?slim=1&episodeId=${encodeURIComponent(epId)}`
        );
        if (!res.ok) return;
        const slice = (await res.json()) as ProjectBundle;
        const shotById = new Map(
          slice.shots.filter((s) => s.episodeId === epId).map((s) => [s.id, s])
        );
        setBundle((prev) => {
          if (!prev) return slice;
          return {
            ...prev,
            shots: prev.shots.map((s) => shotById.get(s.id) || s),
            timelines: { ...prev.timelines, ...slice.timelines },
          };
        });
      } catch {
        loadedEpisodesRef.current.delete(epId);
      }
    },
    [projectId]
  );

  // A part opened from a link was not in the first load, and saving a shot without its keyframes would drop them.
  useEffect(() => {
    if (selectedEpisodeId) void hydrateEpisodeSlice(selectedEpisodeId);
  }, [selectedEpisodeId, hydrateEpisodeSlice]);

  const handleSelectEpisode = useCallback(
    (epId: string) => {
      setSelectedEpisodeId(epId);
      void hydrateEpisodeSlice(epId);
    },
    [hydrateEpisodeSlice]
  );

  // Lazy-load manuscript text when navigating to Manuscript stage, and episode timeline when opening Timeline
  useEffect(() => {
    if (!bundle) return;
    if (
      activeStage === "ingest" &&
      !manuscriptLoadedRef.current &&
      bundle.chapters.some((c) => c.wordCount > 0 && !c.content)
    ) {
      manuscriptLoadedRef.current = true;
      fetch(`/api/projects/${projectId}?slim=1&includeManuscript=1`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: ProjectBundle | null) => {
          if (data?.chapters) {
            setBundle((prev) => (prev ? { ...prev, chapters: data.chapters } : prev));
          }
        })
        .catch(() => {
          manuscriptLoadedRef.current = false;
        });
    }
    const ep = selectedEpisodeId || bundle.episodes[0]?.id;
    if (ep && activeStage === "timeline" && !bundle.timelines[ep]) {
      loadedEpisodesRef.current.delete(ep);
      void hydrateEpisodeSlice(ep);
    }
  }, [activeStage, bundle, projectId, selectedEpisodeId, hydrateEpisodeSlice]);

  const handlePatchEntity = async (
    entity: "project" | "episode" | "character" | "location" | "prop" | "shot",
    data: Record<string, unknown>
  ) => {
    setError(null);
    let prevSnapshot: ProjectBundle | null = null;
    setBundle((prev) => {
      if (!prev) return prev;
      prevSnapshot = prev;
      const itemId = typeof data.id === "string" ? data.id : "";
      if (entity === "project") {
        return { ...prev, project: { ...prev.project, ...(data as Partial<Project>) } };
      }
      if (entity === "episode" && itemId) {
        return {
          ...prev,
          episodes: prev.episodes.map((e) =>
            e.id === itemId ? ({ ...e, ...data } as Episode) : e
          ),
        };
      }
      if (entity === "character" && itemId) {
        return {
          ...prev,
          characters: prev.characters.map((c) =>
            c.id === itemId ? ({ ...c, ...data } as CharacterAsset) : c
          ),
        };
      }
      if (entity === "location" && itemId) {
        return {
          ...prev,
          locations: prev.locations.map((l) =>
            l.id === itemId ? ({ ...l, ...data } as LocationAsset) : l
          ),
        };
      }
      if (entity === "prop" && itemId) {
        return {
          ...prev,
          props: prev.props.map((p) =>
            p.id === itemId ? ({ ...p, ...data } as PropAsset) : p
          ),
        };
      }
      if (entity === "shot" && itemId) {
        return {
          ...prev,
          shots: prev.shots.map((s) =>
            s.id === itemId ? ({ ...s, ...data } as Shot) : s
          ),
        };
      }
      return prev;
    });

    const res = await fetch(`/api/projects/${projectId}?returnEntityOnly=1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity, data }),
    });
    const updated = await res.json();
    if (!res.ok) {
      if (prevSnapshot) setBundle(prevSnapshot);
      setError(updated.error || "Update failed");
      return;
    }

    if (updated.item) {
      setBundle((prev) => {
        if (!prev) return prev;
        if (entity === "project") {
          return { ...prev, project: updated.item as Project };
        }
        if (entity === "episode") {
          const ep = updated.item as Episode;
          const exists = prev.episodes.some((e) => e.id === ep.id);
          return {
            ...prev,
            episodes: exists
              ? prev.episodes.map((e) => (e.id === ep.id ? ep : e))
              : [...prev.episodes, ep],
          };
        }
        if (entity === "character") {
          const ch = updated.item as CharacterAsset;
          const exists = prev.characters.some((c) => c.id === ch.id);
          return {
            ...prev,
            characters: exists
              ? prev.characters.map((c) => (c.id === ch.id ? ch : c))
              : [...prev.characters, ch],
          };
        }
        if (entity === "location") {
          const loc = updated.item as LocationAsset;
          const exists = prev.locations.some((l) => l.id === loc.id);
          return {
            ...prev,
            locations: exists
              ? prev.locations.map((l) => (l.id === loc.id ? loc : l))
              : [...prev.locations, loc],
          };
        }
        if (entity === "prop") {
          const pr = updated.item as PropAsset;
          const exists = prev.props.some((p) => p.id === pr.id);
          return {
            ...prev,
            props: exists
              ? prev.props.map((p) => (p.id === pr.id ? pr : p))
              : [...prev.props, pr],
          };
        }
        if (entity === "shot") {
          const sh = updated.item as Shot;
          const exists = prev.shots.some((s) => s.id === sh.id);
          return {
            ...prev,
            shots: exists
              ? prev.shots.map((s) => (s.id === sh.id ? sh : s))
              : [...prev.shots, sh],
          };
        }
        return prev;
      });
    } else if (updated.project) {
      setBundle(updated as ProjectBundle);
    }
  };

  const handleRunPipeline = async (
    action:
      | "generate_bible"
      | "generate_continuity"
      | "generate_storyboard"
      | "produce_shot"
      | "produce_episode"
      | "regenerate_character_sheet",
    extra?: Record<string, unknown>
  ) => {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/pipeline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...(extra || {}) }),
      });
      const updated = await res.json();
      if (!res.ok) throw new Error(updated.error || "Pipeline failed");
      setBundle(updated);
      if (updated.episodes?.[0]?.id && !selectedEpisodeId) {
        setSelectedEpisodeId(updated.episodes[0].id);
      }
      if (action === "generate_bible") navigateStage("bible");
      if (action === "generate_continuity") navigateStage("continuity");
      if (action === "generate_storyboard") navigateStage("storyboard");
      if (action === "produce_episode") navigateStage("production");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pipeline step failed");
    } finally {
      setBusy(null);
    }
  };

  const handleAutoAssembleTimeline = async () => {
    const epId = selectedEpisodeId || bundle?.episodes[0]?.id;
    if (!epId) return;
    setBusy("auto_assemble");
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/timeline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "auto_assemble", episodeId: epId }),
      });
      const updated = await res.json();
      if (!res.ok) throw new Error(updated.error || "Assemble failed");
      setBundle(updated);
      navigateStage("timeline");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-assemble failed");
    } finally {
      setBusy(null);
    }
  };

  const handleJumpToCharacter = (characterId: string) => {
    setFocusedCharacterId(characterId);
    navigateStage("continuity");
  };

  const handleJumpToEpisode = (episodeId: string) => {
    handleSelectEpisode(episodeId);
    navigateStage("bible");
  };

  const handleSaveTimeline = async (state: TimelineState) => {
    const res = await fetch(`/api/projects/${projectId}/timeline`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save",
        episodeId: state.episodeId,
        state,
      }),
    });
    const updated = await res.json();
    if (res.ok) setBundle(updated);
  };

  const effectiveEpisodeId = selectedEpisodeId || bundle?.episodes[0]?.id || "";

  const stageBadges = useMemo(() => {
    if (!bundle) return {} as Partial<Record<StudioStage, string>>;
    const epShots = bundle.shots.filter((s) => !effectiveEpisodeId || s.episodeId === effectiveEpisodeId);
    const readyShots = epShots.filter((s) => s.status === "ready").length;
    return {
      ingest: String(bundle.chapters.length),
      bible: String(bundle.episodes.length),
      continuity: String(bundle.characters.length),
      storyboard: String(epShots.length),
      production: epShots.length ? `${readyShots}/${epShots.length}` : undefined,
      showdown: "LAB",
    };
  }, [bundle, effectiveEpisodeId]);

  const activeBreadcrumb = useMemo(() => {
    for (const grp of [...PRIMARY_NAV_GROUPS, BACKEND_WORKFLOW_GROUP]) {
      const found = grp.items.find((it) => it.id === activeStage);
      if (found) return { groupTitle: grp.title, item: found };
    }
    return {
      groupTitle: "Studio",
      item: { id: activeStage, label: activeStage, icon: BookOpen },
    };
  }, [activeStage]);

  if (!bundle) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F5F1] text-xs text-[#5E5C55]">
        {error ? (
          <div className="space-y-3 text-center">
            <div className="text-[#9E2A1C]">{error}</div>
            <button
              onClick={() => router.push("/")}
              className="rounded-md bg-[#161614] px-4 py-2 text-xs text-white"
            >
              Back to Library
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" />
            Opening project...
          </div>
        )}
      </div>
    );
  }

  const pendingJobs = (bundle.agentJobs || []).filter(
    (j) => j.status === "pending" || j.status === "in_progress"
  );

  const renderRailContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between">
      {/* Top Identity Block */}
      <div className="border-b border-[#E5E2DA] px-3 py-3">
        <div className={`flex items-center ${collapsed ? "justify-center" : "gap-2"}`}>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E5E2DA] bg-white text-[#5E5C55] transition hover:border-[#161614] hover:text-[#161614]"
            title="Back to Studio Library"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <MovieTimeCrest size={26} />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-editorial text-sm font-normal text-[#161614]">
                {bundle.project.title}
              </h1>
              <p className="truncate font-mono text-[10px] text-[#8A877E]">
                {bundle.project.aspectRatio} · {bundle.episodes.length} ep · {bundle.characters.length} cast
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation drawer"
            className="rounded-md p-1 text-[#5E5C55] hover:bg-[#EFECE6] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Creative Production Zones */}
      <nav aria-label="Primary Studio Stages" className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3.5">
        <div>
          <Link
            href={`/generations?projectId=${encodeURIComponent(projectId)}`}
            title={collapsed ? "Generations & Queue" : undefined}
            className={`group flex w-full items-center ${
              collapsed ? "justify-center px-1.5 py-2" : "justify-between px-2.5 py-2"
            } rounded-lg border border-[#E5C9C2] bg-[#FDF6F4] text-xs font-semibold text-[#161614] transition hover:border-[#C84B31]`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Layers className="h-4 w-4 shrink-0 text-[#C84B31]" />
              {!collapsed && <span className="truncate">Generations &amp; Queue</span>}
            </span>
            {!collapsed && (
              <span className="shrink-0 rounded-full bg-[#C84B31] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-white">
                LIVE
              </span>
            )}
          </Link>
        </div>
        {PRIMARY_NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            {!collapsed && (
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                {group.title}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeStage === item.id;
              const badge = stageBadges[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateStage(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={`group relative flex w-full items-center ${
                    collapsed ? "justify-center px-1.5 py-2" : "justify-between px-2.5 py-2"
                  } rounded-lg text-xs font-medium transition ${
                    isActive
                      ? "border border-[#E5E2DA] bg-white text-[#161614] shadow-2xs"
                      : "border border-transparent text-[#5E5C55] hover:bg-white/70 hover:text-[#161614]"
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#C84B31]" />
                  )}
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? "text-[#C84B31]"
                          : item.highlight
                            ? "text-[#C84B31]/80 group-hover:text-[#C84B31]"
                            : "text-[#8A877E] group-hover:text-[#161614]"
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && badge && (
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                        item.highlight
                          ? "bg-[#FDF6F4] font-semibold text-[#C84B31] border border-[#E5C9C2]"
                          : isActive
                            ? "bg-[#EFECE6] text-[#161614]"
                            : "bg-[#EFECE6]/70 text-[#8A877E]"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Recessed Bottom Backend Workflows & AI Director Section */}
      <div className="border-t border-[#E5E2DA] bg-[#F2EFE8]/85 px-2.5 py-3 space-y-1.5">
        {!collapsed && (
          <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
            {BACKEND_WORKFLOW_GROUP.title}
          </div>
        )}
        {BACKEND_WORKFLOW_GROUP.items.map((item) => {
          const Icon = item.icon;
          const isActive = activeStage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateStage(item.id)}
              title={collapsed ? `Backend Workflow: ${item.label}` : undefined}
              className={`relative flex w-full items-center ${
                collapsed ? "justify-center px-1.5 py-1.5" : "justify-between px-2.5 py-1.5"
              } rounded-lg text-xs font-medium transition ${
                isActive
                  ? "border border-[#E5E2DA] bg-white text-[#161614] shadow-2xs"
                  : "border border-transparent text-[#5E5C55] hover:bg-white/80 hover:text-[#161614]"
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#C84B31]" />
              )}
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? "text-[#C84B31]" : "text-[#8A877E]"
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!collapsed && (
                <span className="rounded bg-[#E5E2DA]/70 px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#5E5C55]">
                  Engine
                </span>
              )}
            </button>
          );
        })}

        <div className="border-t border-[#E5E2DA] pt-2 pb-1 space-y-1.5">
          {!collapsed && (
            <div className="flex items-center gap-1.5">
              <Link
                href="/control-room"
                className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-semibold text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
              >
                <Gauge className="h-3 w-3 text-[#C84B31]" /> Control
              </Link>
              <Link
                href="/fleet"
                className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-semibold text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
              >
                <Zap className="h-3 w-3 text-[#C84B31]" /> Fleet
              </Link>
              <Link
                href="/channel-analyzer"
                className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-semibold text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
              >
                <TrendingUp className="h-3 w-3 text-[#C84B31]" /> Analyzer
              </Link>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setAiOpen(true);
            }}
            title={collapsed ? "AI Director & Video Vision (Codex)" : undefined}
            className={`flex w-full items-center ${
              collapsed ? "justify-center px-1.5 py-2" : "justify-between px-2.5 py-2"
            } rounded-lg bg-[#161614] text-xs font-semibold text-white transition hover:bg-[#C84B31]`}
          >
            <span className="flex items-center gap-2">
              <Bot className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && <span>AI Director &amp; Vision</span>}
            </span>
            {!collapsed && (
              <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[9px]">
                Codex
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F5F1] text-[#161614]">
      {/* Desktop & Tablet Collapsible Left Studio Rail (visible 640px+) */}
      <aside
        aria-label="Studio Sidebar Menu"
        className={`studio-chrome hidden sm:block shrink-0 border-r border-[#E5E2DA] bg-[#FAF9F5] transition-[width] duration-200 sticky top-0 h-screen ${
          railCollapsed ? "w-[60px]" : "w-[214px] lg:w-[238px]"
        }`}
      >
        {renderRailContent(railCollapsed)}
      </aside>

      {/* Phone Drawer Navigation (< 640px) */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex sm:hidden">
          <button
            type="button"
            aria-label="Close navigation drawer"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
          />
          <aside className="relative z-10 h-full w-[264px] border-r border-[#E5E2DA] bg-[#FAF9F5] shadow-2xl">
            {renderRailContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        {/* Top Command Bar (Wraps cleanly on narrow split panes) */}
        <header className="studio-chrome sticky top-0 z-30 min-h-14 border-b border-[#E5E2DA] bg-[#F6F5F1]/95 backdrop-blur">
          <div className="mx-auto flex min-h-14 max-w-[1620px] flex-wrap items-center justify-between gap-2 px-4 py-2 2xl:flex-nowrap lg:px-6">
            {/* Left: Rail Toggle + Breadcrumb */}
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open Studio Navigation"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E2DA] bg-white text-[#161614] hover:border-[#161614] sm:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleRail}
                aria-label={railCollapsed ? "Expand Studio sidebar" : "Collapse Studio sidebar"}
                title={railCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E2DA] bg-white text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
              >
                {railCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>

              <div className="flex min-w-0 items-center gap-1.5 text-xs">
                <span className="hidden sm:inline text-[#8A877E] truncate">
                  {activeBreadcrumb.groupTitle}
                </span>
                <ChevronRight className="hidden sm:inline h-3.5 w-3.5 shrink-0 text-[#CBC7BC]" />
                <span className="truncate font-semibold text-[#161614]">
                  {activeBreadcrumb.item.label}
                </span>
                {activeBreadcrumb.item.isBackend && (
                  <button
                    type="button"
                    onClick={() => navigateStage("showdown")}
                    className="ml-2 hidden md:inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border border-[#E5C9C2] bg-[#FDF6F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#C84B31] hover:bg-[#C84B31] hover:text-white transition"
                    title="Return to side-by-side Showdown comparisons"
                  >
                    <Trophy className="h-3 w-3 shrink-0" /> Compare in Showdown
                  </button>
                )}
              </div>
            </div>

            {/* Right: Episode Picker, Cmd+K, Wizard, GPU Fleet, Sync, Settings */}
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
              {bundle.episodes.length > 0 && (
                <select
                  value={effectiveEpisodeId}
                  onChange={(e) => handleSelectEpisode(e.target.value)}
                  className="hidden xl:block max-w-[195px] truncate rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#161614] focus:border-[#161614] focus:outline-none"
                  title="Active Part (synced across Series Bible, Storyboard, Production & Timeline)"
                >
                  {bundle.episodes.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      Part {ep.episodeNumber}: {ep.title}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
                title="Quick Jump Palette (⌘K)"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Jump</span>
                <kbd className="rounded bg-[#EFECE6] px-1 py-0.5 font-mono text-[10px] text-[#5E5C55]">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => navigateStage("help_coach")}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
                  activeStage === "help_coach"
                    ? "border-[#161614] bg-[#161614] text-white"
                    : "border-[#E5E2DA] bg-[#FDF6F4] text-[#C84B31] hover:border-[#C84B31]"
                }`}
                title="Open Autonomous Help Coach (Describe what you want -> auto download LoRAs & generate)"
              >
                <Compass className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Help Coach</span>
              </button>

              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#b03e26]"
                title="Open Guided Video Production Wizard & Presets"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Wizard</span>
              </button>

              <ColabBadge />
              <GpuWorkersBadge />
              <StudioUpdateButton />

              <button
                type="button"
                onClick={() => loadBundle({ episodeId: effectiveEpisodeId })}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
                title="Sync from PostgreSQL"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Sync</span>
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
                title="MCP & Model Settings"
              >
                <Plug className="h-3.5 w-3.5 text-[#C84B31]" />
                <span className="hidden lg:inline">Models</span>
              </button>

              <ThemeToggle compact />
            </div>
          </div>
        </header>

        <div className="studio-chrome">
          <GenerationQueueBanner projectId={projectId} />
        </div>

        {/* Main Stage Workspace */}
        <main className="mx-auto w-full max-w-[1620px] flex-1 px-4 py-6 lg:px-6">
          {pendingJobs.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5C9C2] bg-[#FDF6F4] px-4 py-3 text-xs text-[#161614]">
              <div>
                <strong>{pendingJobs.length} job(s)</strong> queued for{" "}
                <strong>Antigravity MCP</strong>. Tell Antigravity:{" "}
                <code className="rounded border border-[#E5E2DA] bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#C84B31]">
                  process pending MovieTime Studio jobs
                </code>{" "}
                then click Sync.
              </div>
              <button
                type="button"
                onClick={() => loadBundle({ episodeId: effectiveEpisodeId })}
                className="flex items-center gap-1 rounded-md bg-[#161614] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#2E2E2B]"
              >
                <RefreshCw className="h-3 w-3" />
                Sync Now
              </button>
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-4 py-3 text-xs text-[#9E2A1C]">
              {error}
            </div>
          )}

          {activeStage === "ingest" && (
            <BookIngestStage
              bundle={bundle}
              busy={busy}
              onBundleUpdate={setBundle}
              onRunPipeline={handleRunPipeline}
              onNavigateStage={navigateStage}
            />
          )}

          {activeStage === "bible" && (
            <SeriesBibleStage
              bundle={bundle}
              busy={busy}
              initialEpisodeId={effectiveEpisodeId}
              onSelectEpisode={handleSelectEpisode}
              onPatchEntity={handlePatchEntity}
              onRunPipeline={handleRunPipeline}
              onSelectCharacter={handleJumpToCharacter}
              onNavigateStage={navigateStage}
            />
          )}

          {activeStage === "continuity" && (
            <ContinuityBibleStage
              bundle={bundle}
              busy={busy}
              focusedCharacterId={focusedCharacterId}
              onBundleUpdate={setBundle}
              onPatchEntity={handlePatchEntity}
              onRunPipeline={handleRunPipeline}
              onJumpToEpisode={handleJumpToEpisode}
            />
          )}

          {activeStage === "storyboard" && (
            <StoryboardStage
              bundle={bundle}
              selectedEpisodeId={effectiveEpisodeId}
              onSelectEpisode={handleSelectEpisode}
              busy={busy}
              onBundleUpdate={setBundle}
              onPatchShot={(shot: Shot) =>
                handlePatchEntity("shot", shot as unknown as Record<string, unknown>)
              }
              onRunPipeline={handleRunPipeline}
              onOpenProduction={() => navigateStage("production")}
              onSelectCharacter={handleJumpToCharacter}
              onNavigateStage={navigateStage}
            />
          )}

          {activeStage === "board" && (
            <ProductionBoardStage
              bundle={bundle}
              selectedEpisodeId={effectiveEpisodeId}
              onSelectEpisode={handleSelectEpisode}
              onPatchShot={(shot: Shot) =>
                handlePatchEntity("shot", shot as unknown as Record<string, unknown>)
              }
              onNavigateStage={navigateStage}
            />
          )}

          {activeStage === "characters_3d" && <Characters3dStage projectId={projectId} vertical={bundle.project.aspectRatio === "9:16"} onCastChanged={loadBundle} settingsOpen={settingsOpen} onOpenSettings={() => setSettingsOpen(true)} />}

          {activeStage === "shot_lab" && <ShotLabStage bundle={bundle} selectedEpisodeId={effectiveEpisodeId} />}

          {activeStage === "production" && (
            <ProductionQueueStage
              bundle={bundle}
              selectedEpisodeId={effectiveEpisodeId}
              onSelectEpisode={handleSelectEpisode}
              busy={busy}
              onBundleUpdate={setBundle}
              onRunPipeline={handleRunPipeline}
              onAutoAssembleTimeline={handleAutoAssembleTimeline}
              onNavigateStage={navigateStage}
            />
          )}

          {activeStage === "timeline" && (
            <TimelineEditorStage
              bundle={bundle}
              selectedEpisodeId={effectiveEpisodeId}
              onSelectEpisode={handleSelectEpisode}
              onSaveTimeline={handleSaveTimeline}
              onAutoAssemble={handleAutoAssembleTimeline}
              onBundleUpdate={setBundle}
              onNavigateStage={navigateStage}
            />
          )}

          {activeStage === "cinema_studio" && (
            <CinemaStudioStage
              bundle={bundle}
              onOpenSettings={() => setSettingsOpen(true)}
              onNavigateStage={navigateStage}
              onLaunchFilm={(slug) => setPreferredFilmSlug(slug)}
            />
          )}

          {activeStage === "trend_lab" && (
            <TrendLabStage
              projectId={projectId}
              onNavigateStage={navigateStage}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {activeStage === "video_styles" && <VideoStylesStage projectId={projectId} onNavigateStage={navigateStage} />}

          {activeStage === "trends" && (
            <ViralTrendsStage
              bundle={bundle}
              onNavigateStage={navigateStage}
            />
          )}

          {activeStage === "explainers" && (
            <ExplainerStudioStage
              bundle={bundle}
              selectedEpisodeId={effectiveEpisodeId}
              onBundleUpdate={setBundle}
              onNavigateStage={navigateStage}
            />
          )}

          {activeStage === "showdown" && (
            <ShowdownStage
              bundle={bundle}
              selectedEpisodeId={effectiveEpisodeId}
              onBundleUpdate={setBundle}
              onNavigateStage={navigateStage}
              onInspectVideo={(relPath) => {
                setAiInspectMedia(relPath);
                setAiOpen(true);
              }}
            />
          )}

          {activeStage === "release" && (
            <ReleaseHubStage bundle={bundle} onNavigateStage={navigateStage} />
          )}

          {activeStage === "motion_guide" && (
            <MotionGuideStage
              bundle={bundle}
              onBundleUpdate={setBundle}
              onOpenInTimeline={(episodeId) => {
                handleSelectEpisode(episodeId);
                navigateStage("timeline");
              }}
              onNavigateStage={navigateStage}
              preferredFilmSlug={preferredFilmSlug}
            />
          )}

          {activeStage === "comfyui" && (
            <ComfyWorkflowStage bundle={bundle} onNavigateStage={navigateStage} />
          )}

          {activeStage === "lora_manager" && (
            <LoraManagerStage
              bundle={bundle}
              onOpenSettings={() => setSettingsOpen(true)}
              onNavigateStage={navigateStage}
            />
          )}

          {activeStage === "help_coach" && (
            <HelpCoachStage
              bundle={bundle}
              onOpenSettings={() => setSettingsOpen(true)}
              onNavigateStage={navigateStage}
            />
          )}

          {activeStage === "generator" && (
            <LocalGeneratorStage
              bundle={bundle}
              selectedEpisodeId={effectiveEpisodeId}
              onSelectEpisode={handleSelectEpisode}
              onBundleUpdate={setBundle}
              onOpenSettings={() => setSettingsOpen(true)}
              onNavigateStage={navigateStage}
            />
          )}
        </main>
      </div>

      <AiAssistantSidebar
        bundle={bundle}
        activeStage={activeStage}
        selectedEpisodeId={effectiveEpisodeId}
        open={aiOpen}
        onOpenChange={setAiOpen}
        hideFloatingTrigger
        initialMediaPath={aiInspectMedia}
      />

      <StudioCommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        bundle={bundle}
        activeStage={activeStage}
        selectedEpisodeId={effectiveEpisodeId}
        onSelectStage={navigateStage}
        onSelectEpisode={handleSelectEpisode}
        onOpenWizard={() => setWizardOpen(true)}
        onOpenAiSidebar={() => setAiOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onSync={() => loadBundle({ episodeId: effectiveEpisodeId })}
      />

      <WorkflowWizardModal
        open={wizardOpen}
        bundle={bundle}
        onClose={() => setWizardOpen(false)}
        onNavigateStage={navigateStage}
        onLaunchFilm={(slug) => setPreferredFilmSlug(slug)}
      />

      <ProviderSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <ImageLightbox />
    </div>
  );
}
