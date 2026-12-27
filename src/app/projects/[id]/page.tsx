"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Box,
  Camera,
  Clapperboard,
  Film,
  Flame,
  Globe,
  Loader2,
  Moon,
  Plug,
  RefreshCw,
  Scissors,
  Server,
  Sparkles,
  Sun,
  Users,
} from "lucide-react";
import { ProviderSettingsModal } from "@/components/settings/ProviderSettingsModal";
import { GpuWorkersBadge } from "@/components/ui/GpuWorkersBadge";
import { StudioUpdateButton } from "@/components/ui/StudioUpdateButton";
import { ImageLightbox } from "@/components/ui/ImageLightbox";
import { BookIngestStage } from "@/components/stages/BookIngestStage";
import { ContinuityBibleStage } from "@/components/stages/ContinuityBibleStage";
import { ExplainerStudioStage } from "@/components/stages/ExplainerStudioStage";
import { LocalGeneratorStage } from "@/components/stages/LocalGeneratorStage";
import type { PreviewAsset } from "@/lib/previz";
import { PrevizStage } from "@/components/stages/PrevizStage";
import { ProductionQueueStage } from "@/components/stages/ProductionQueueStage";
import { ReleaseHubStage } from "@/components/stages/ReleaseHubStage";
import { SeriesBibleStage } from "@/components/stages/SeriesBibleStage";
import { StoryboardStage } from "@/components/stages/StoryboardStage";
import { TimelineEditorStage } from "@/components/stages/TimelineEditorStage";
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

const Studio = dynamic(() => import("@/components/director/Studio"), {ssr:false,loading:()=> <div className="min-h-screen bg-zinc-950 p-10 text-white">Opening 3D Studio…</div>});

const STAGES: Array<{
  id: StudioStage;
  num: string;
  label: string;
  icon: typeof BookOpen;
}> = [
  { id: "ingest", num: "01", label: "Manuscript", icon: BookOpen },
  { id: "bible", num: "02", label: "Series Bible", icon: Film },
  { id: "continuity", num: "03", label: "Continuity", icon: Users },
  { id: "generator", num: "04", label: "Generator", icon: Sparkles },
  { id: "storyboard", num: "05", label: "Storyboard", icon: Camera },
  { id: "director", num: "05B", label: "3D Studio", icon: Box },
  { id: "previz", num: "05C", label: "Quick Preview", icon: Box },
  { id: "production", num: "06", label: "Production", icon: Clapperboard },
  { id: "timeline", num: "07", label: "Timeline", icon: Scissors },
  { id: "release", num: "08", label: "Release Hub", icon: Globe },
  { id: "explainers", num: "09", label: "Explainers", icon: Flame },
];

type WorkspaceId = "story" | "director" | "timeline" | "release";

const WORKSPACES: Array<{
  id: WorkspaceId;
  label: string;
  shortcut: string;
  icon: typeof BookOpen;
  stages: StudioStage[];
}> = [
  {
    id: "story",
    label: "Story & World",
    shortcut: "Alt+1",
    icon: BookOpen,
    stages: ["ingest", "bible", "continuity"],
  },
  {
    id: "director",
    label: "Director & Storyboard",
    shortcut: "Alt+2",
    icon: Clapperboard,
    stages: ["storyboard", "generator", "director", "previz", "production"],
  },
  {
    id: "timeline",
    label: "Timeline & Audio",
    shortcut: "Alt+3",
    icon: Scissors,
    stages: ["timeline"],
  },
  {
    id: "release",
    label: "Release & Growth",
    shortcut: "Alt+4",
    icon: Globe,
    stages: ["release", "explainers"],
  },
];

export default function ProjectStudioPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = params.id;

  const [directorEntry, setDirectorEntry] = useState<{
    shot?: string;
    finish?: boolean;
    from: StudioStage;
  }>({ from: "storyboard" });
  const [preview, setPreview] = useState<PreviewAsset>();
  const [bundle, setBundle] = useState<ProjectBundle | null>(null);
  const [activeStage, setActiveStage] = useState<StudioStage>("ingest");
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string>("");
  const [focusedCharacterId, setFocusedCharacterId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  const loadedEpisodesRef = useRef<Set<string>>(new Set());
  const manuscriptLoadedRef = useRef(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("movietime_theme");
      if (saved === "dark" || saved === "light") setTheme(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem("movietime_theme", next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector(".ds")) return;
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === "Digit1" || e.key === "1") {
        e.preventDefault();
        setActiveStage("ingest");
      } else if (e.code === "Digit2" || e.key === "2") {
        e.preventDefault();
        setActiveStage("storyboard");
      } else if (e.code === "Digit3" || e.key === "3") {
        e.preventDefault();
        setActiveStage("timeline");
      } else if (e.code === "Digit4" || e.key === "4") {
        e.preventDefault();
        setActiveStage("release");
      } else if (e.code === "Digit5" || e.key === "5") {
        e.preventDefault();
        window.open("/fleet", "_blank", "noopener,noreferrer");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
      const query = new URLSearchParams(window.location.search);
      const direct = query.get("stage")==="director";
      setActiveStage((prev) => direct ? "director" : data.project.stage || prev);
      const requested = query.get("episode");
      if (direct) {
        setDirectorEntry({
          shot: query.get("shot") || undefined,
          finish: query.get("mode") === "finish",
          from: "storyboard",
        });
      }
      if (direct && requested && data.episodes.some(ep=>ep.id===requested)) {
        setSelectedEpisodeId(requested);
        return;
      }
      if (data.episodes[0]?.id) {
        setSelectedEpisodeId((prev) => prev || data.episodes[0].id);
      }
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
      if (action === "generate_bible") setActiveStage("bible");
      if (action === "generate_continuity") setActiveStage("continuity");
      if (action === "generate_storyboard") setActiveStage("storyboard");
      if (action === "produce_episode") setActiveStage("production");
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
      setActiveStage("timeline");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-assemble failed");
    } finally {
      setBusy(null);
    }
  };

  const handleJumpToCharacter = (characterId: string) => {
    setFocusedCharacterId(characterId);
    setActiveStage("continuity");
  };

  const handleJumpToEpisode = (episodeId: string) => {
    handleSelectEpisode(episodeId);
    setActiveStage("bible");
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
    if (!res.ok) throw new Error(updated.error || "Could not save this timeline.");
    setBundle(updated);
  };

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

  const effectiveEpisodeId = selectedEpisodeId || bundle.episodes[0]?.id || "";
  const openDirector = (shot?: string, finish = false) => {
    const query = new URLSearchParams({ stage: "director", episode: effectiveEpisodeId });
    if (shot) query.set("shot", shot);
    if (finish) query.set("mode", "finish");
    window.history.replaceState(null, "", window.location.pathname + "?" + query);
    setDirectorEntry({ shot, finish, from: activeStage });
    setActiveStage("director");
  };
  if (activeStage === "director") {
    const leave = (stage: StudioStage) => {
      window.history.replaceState(null,"",window.location.pathname);
      setActiveStage(stage);
    };
    return <>
      <Studio key={effectiveEpisodeId} bundle={bundle} episode={effectiveEpisodeId}
        startShot={directorEntry.shot} startFinish={directorEntry.finish}
        exit={() => leave(directorEntry.from)} settings={() => setSettingsOpen(true)}
        timeline={asset=>{setPreview(asset);leave("timeline")}} />
      <ProviderSettingsModal open={settingsOpen} onClose={()=>setSettingsOpen(false)} />
    </>;
  }
  const pendingJobs = (bundle.agentJobs || []).filter(
    (j) => j.status === "pending" || j.status === "in_progress"
  );
  const currentWorkspace =
    WORKSPACES.find((w) => w.stages.includes(activeStage)) || WORKSPACES[0];
  const currentWorkspaceStages = STAGES.filter((st) =>
    currentWorkspace.stages.includes(st.id)
  );

  return (
    <div
      data-cinema-theme={theme}
      className={`movietime-workspace flex min-h-screen flex-col transition-colors ${
        theme === "dark"
          ? "bg-[#111215] text-[#F1EFEA]"
          : "bg-[#F6F5F1] text-[#161614]"
      }`}
    >
      {theme === "dark" && (
        <style jsx global>{`
          [data-cinema-theme="dark"] .bg-white {
            background-color: #181a20 !important;
            color: #f1efea;
          }
          [data-cinema-theme="dark"] .bg-\[\#FAF9F6\] {
            background-color: #13151a !important;
          }
          [data-cinema-theme="dark"] .bg-\[\#F6F5F1\] {
            background-color: #111215 !important;
          }
          [data-cinema-theme="dark"] .bg-\[\#EFECE6\] {
            background-color: #1f222a !important;
          }
          [data-cinema-theme="dark"] .text-\[\#161614\] {
            color: #f1efea !important;
          }
          [data-cinema-theme="dark"] .text-\[\#5E5C55\] {
            color: #b4b1a9 !important;
          }
          [data-cinema-theme="dark"] .text-\[\#8A877E\] {
            color: #8f8c84 !important;
          }
          [data-cinema-theme="dark"] .border-\[\#E5E2DA\],
          [data-cinema-theme="dark"] .border-\[\#ECE9E2\],
          [data-cinema-theme="dark"] .border-\[\#F0EEE8\] {
            border-color: #2b2e37 !important;
          }
          [data-cinema-theme="dark"] .bg-\[\#161614\] {
            background-color: #c84b31 !important;
          }
        `}</style>
      )}

      {/* Studio Top Bar */}
      <header
        className={`lg:sticky top-0 z-30 border-b backdrop-blur ${
          theme === "dark"
            ? "border-[#2B2E37] bg-[#14161B]/95"
            : "border-[#E5E2DA] bg-[#F6F5F1]/95"
        }`}
      >
        <div className="mx-auto flex max-w-[1540px] flex-wrap items-center justify-between gap-3 px-5 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => router.push("/")}
              className="rounded-md border border-[#E5E2DA] bg-white p-1.5 text-[#5E5C55] transition hover:border-[#161614] hover:text-[#161614]"
              title="Back to Studio Library"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 title={bundle.project.title} className="max-w-[65vw] truncate font-editorial text-base font-normal text-[#161614] md:max-w-60">
                {bundle.project.title}
              </h1>
              <p className="font-mono text-[11px] text-[#8A877E]">
                {bundle.project.aspectRatio} · {bundle.episodes.length} ep ·{" "}
                {bundle.characters.length} cast
              </p>
            </div>
          </div>

          {/* Workspace navigation */}
          <nav
            aria-label="Primary Workspaces"
            className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[#E5E2DA] bg-[#EFECE6] p-1"
          >
            {WORKSPACES.map((ws) => {
              const Icon = ws.icon;
              const isActive = currentWorkspace.id === ws.id;
              return (
                <button
                  key={ws.id}
                  onClick={() => {
                    if (!ws.stages.includes(activeStage)) {
                      setActiveStage(ws.stages[0]);
                    }
                  }}
                  aria-label={ws.label}
                  aria-pressed={isActive}
                  title={`${ws.label} (${ws.shortcut})`}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? "bg-white text-[#161614] shadow-xs"
                      : "text-[#5E5C55] hover:text-[#161614]"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      isActive ? "text-[#C84B31]" : "text-[#8A877E]"
                    }`}
                  />
                  <span className="hidden md:inline">{ws.label}</span>
                </button>
              );
            })}
            <a
              href="/fleet"
              target="_blank"
              rel="noreferrer"
              title="Fleet & Sync Dashboard (Alt+5)"
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#5E5C55] transition hover:bg-white/60 hover:text-[#161614]"
            >
              <Server className="h-3.5 w-3.5 text-[#C84B31]" />
              <span className="hidden md:inline">Fleet &amp; Sync ↗</span>
            </a>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            {bundle.episodes.length > 0 && (
              <select
                value={effectiveEpisodeId}
                onChange={(e) => handleSelectEpisode(e.target.value)}
                className="max-w-[210px] truncate rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#161614] focus:border-[#161614] focus:outline-none"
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
              onClick={() => loadBundle({ episodeId: effectiveEpisodeId })}
              className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#CBC7BC] hover:text-[#161614]"
              title="Sync from PostgreSQL"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync
            </button>
            <button
              onClick={toggleTheme}
              className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#CBC7BC] hover:text-[#161614]"
              title={theme === "dark" ? "Switch to Daylight Studio theme" : "Switch to Dark Cinema Suite theme"}
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#5E5C55]" />
              )}
            </button>
            <GpuWorkersBadge />
            <StudioUpdateButton />
            <button
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#CBC7BC]"
            >
              <Plug className="h-3.5 w-3.5 text-[#C84B31]" />
              MCP &amp; Models
            </button>
          </div>
        </div>

        {/* Contextual Sub-Stage Strip */}
        {currentWorkspaceStages.length > 1 && (
          <div
            className={`border-t ${
              theme === "dark" ? "border-[#23262F] bg-[#111215]/70" : "border-[#ECE9E2] bg-[#FAF9F6]/80"
            }`}
          >
            <div className="mx-auto flex max-w-[1540px] items-center gap-1 overflow-x-auto px-5 py-2">
              {currentWorkspaceStages.map((st) => {
                const Icon = st.icon;
                const isActive = activeStage === st.id;
                return (
                  <button
                    key={st.id}
                    onClick={() => st.id === "director" ? openDirector() : setActiveStage(st.id)}
                    aria-pressed={isActive}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      isActive
                        ? "border-[#C84B31] bg-white text-[#161614] shadow-xs"
                        : "border-transparent text-[#5E5C55] hover:border-[#E5E2DA] hover:bg-white/60 hover:text-[#161614]"
                    }`}
                  >
                    <Icon
                      className={`h-3 w-3 ${
                        isActive ? "text-[#C84B31]" : "text-[#8A877E]"
                      }`}
                    />
                    <span className="hidden font-mono text-[10px] text-[#8A877E] lg:inline">{st.num}</span>
                    <span>{st.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Main Stage Canvas */}
      <main className="mx-auto w-full max-w-[1540px] flex-1 px-5 py-6">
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

        {activeStage === "generator" && (
          <LocalGeneratorStage
            bundle={bundle}
            selectedEpisodeId={effectiveEpisodeId}
            onSelectEpisode={handleSelectEpisode}
            onBundleUpdate={setBundle}
            onOpenSettings={() => setSettingsOpen(true)}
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
            onOpenPreviz={() => openDirector()}
            onOpenDirector={openDirector}
            onOpenProduction={() => setActiveStage("production")}
            onSelectCharacter={handleJumpToCharacter}
          />
        )}

        {activeStage === "previz" && (
          <PrevizStage key={effectiveEpisodeId} project={projectId} episode={effectiveEpisodeId}
            shots={bundle.shots.filter(s => s.episodeId === effectiveEpisodeId)}
            sendToTimeline={(asset) => { setPreview(asset); setActiveStage("timeline"); }}
            navigate={setActiveStage} />
        )}

        {activeStage === "production" && (
          <ProductionQueueStage
            bundle={bundle}
            selectedEpisodeId={effectiveEpisodeId}
            onSelectEpisode={handleSelectEpisode}
            busy={busy}
            onBundleUpdate={setBundle}
            onRunPipeline={handleRunPipeline}
            onAutoAssembleTimeline={handleAutoAssembleTimeline}
            onOpenDirector={openDirector}
          />
        )}

        {activeStage === "timeline" && (
          <TimelineEditorStage
            preview={preview?.episode === effectiveEpisodeId ? preview : undefined}
            bundle={bundle}
            selectedEpisodeId={effectiveEpisodeId}
            onSelectEpisode={handleSelectEpisode}
            onSaveTimeline={handleSaveTimeline}
            onOpenDirector={openDirector}
            onAutoAssemble={handleAutoAssembleTimeline}
            onBundleUpdate={setBundle}
          />
        )}

        {activeStage === "release" && <ReleaseHubStage bundle={bundle} />}

        {activeStage === "explainers" && <ExplainerStudioStage bundle={bundle} />}
      </main>

      <ProviderSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <ImageLightbox />
    </div>
  );
}
