"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Camera,
  Clapperboard,
  Film,
  Flame,
  Globe,
  Loader2,
  Plug,
  RefreshCw,
  Scissors,
  Sparkles,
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
import { ProductionQueueStage } from "@/components/stages/ProductionQueueStage";
import { ReleaseHubStage } from "@/components/stages/ReleaseHubStage";
import { SeriesBibleStage } from "@/components/stages/SeriesBibleStage";
import { StoryboardStage } from "@/components/stages/StoryboardStage";
import { TimelineEditorStage } from "@/components/stages/TimelineEditorStage";
import type { ProjectBundle, Shot, StudioStage, TimelineState } from "@/lib/types";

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
  { id: "production", num: "06", label: "Production", icon: Clapperboard },
  { id: "timeline", num: "07", label: "Timeline", icon: Scissors },
  { id: "release", num: "08", label: "Release Hub", icon: Globe },
  { id: "explainers", num: "09", label: "Explainers", icon: Flame },
];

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

  const loadBundle = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}`);
    if (!res.ok) {
      setError("Project not found.");
      return;
    }
    const data = (await res.json()) as ProjectBundle;
    setBundle(data);
    setActiveStage((prev) => (prev ? data.project.stage || prev : "ingest"));
    if (data.episodes[0]?.id) {
      setSelectedEpisodeId((prev) => prev || data.episodes[0].id);
    }
  }, [projectId]);

  useEffect(() => {
    loadBundle();
  }, [loadBundle]);

  const handlePatchEntity = async (
    entity: "project" | "episode" | "character" | "location" | "prop" | "shot",
    data: Record<string, unknown>
  ) => {
    setError(null);
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity, data }),
    });
    const updated = await res.json();
    if (!res.ok) {
      setError(updated.error || "Update failed");
      return;
    }
    setBundle(updated);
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
    setSelectedEpisodeId(episodeId);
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
    if (res.ok) setBundle(updated);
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
  const pendingJobs = (bundle.agentJobs || []).filter(
    (j) => j.status === "pending" || j.status === "in_progress"
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F5F1] text-[#161614]">
      {/* Studio Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E5E2DA] bg-[#F6F5F1]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1540px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push("/")}
              className="rounded-md border border-[#E5E2DA] bg-white p-1.5 text-[#5E5C55] transition hover:border-[#161614] hover:text-[#161614]"
              title="Back to Studio Library"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="font-editorial text-base font-normal text-[#161614]">
                {bundle.project.title}
              </h1>
              <p className="font-mono text-[11px] text-[#8A877E]">
                {bundle.project.aspectRatio} · {bundle.episodes.length} ep ·{" "}
                {bundle.characters.length} cast
              </p>
            </div>
          </div>

          {/* 6-Stage Segmented Stepper */}
          <nav className="flex flex-wrap items-center gap-0.5 rounded-lg border border-[#E5E2DA] bg-[#EFECE6] p-0.5">
            {STAGES.map((st) => {
              const Icon = st.icon;
              const isActive = activeStage === st.id;
              return (
                <button
                  key={st.id}
                  onClick={() => setActiveStage(st.id)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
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
                  <span className="hidden sm:inline">{st.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {bundle.episodes.length > 0 && (
              <select
                value={effectiveEpisodeId}
                onChange={(e) => setSelectedEpisodeId(e.target.value)}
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
              onClick={loadBundle}
              className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#CBC7BC] hover:text-[#161614]"
              title="Sync from PostgreSQL"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync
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
              onClick={loadBundle}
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
            onSelectEpisode={setSelectedEpisodeId}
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
            onSelectEpisode={setSelectedEpisodeId}
            onBundleUpdate={setBundle}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {activeStage === "storyboard" && (
          <StoryboardStage
            bundle={bundle}
            selectedEpisodeId={effectiveEpisodeId}
            onSelectEpisode={setSelectedEpisodeId}
            busy={busy}
            onBundleUpdate={setBundle}
            onPatchShot={(shot: Shot) =>
              handlePatchEntity("shot", shot as unknown as Record<string, unknown>)
            }
            onRunPipeline={handleRunPipeline}
            onOpenProduction={() => setActiveStage("production")}
            onSelectCharacter={handleJumpToCharacter}
          />
        )}

        {activeStage === "production" && (
          <ProductionQueueStage
            bundle={bundle}
            selectedEpisodeId={effectiveEpisodeId}
            onSelectEpisode={setSelectedEpisodeId}
            busy={busy}
            onBundleUpdate={setBundle}
            onRunPipeline={handleRunPipeline}
            onAutoAssembleTimeline={handleAutoAssembleTimeline}
          />
        )}

        {activeStage === "timeline" && (
          <TimelineEditorStage
            bundle={bundle}
            selectedEpisodeId={effectiveEpisodeId}
            onSelectEpisode={setSelectedEpisodeId}
            onSaveTimeline={handleSaveTimeline}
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
