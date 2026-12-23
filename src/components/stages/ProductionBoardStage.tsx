"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Box, Clapperboard, Film, ImageIcon, Loader2, Play, RefreshCw, User } from "lucide-react";
import { DepartmentStrip } from "@/components/production/DepartmentStrip";
import { DirectorDailiesModal } from "@/components/ui/DirectorDailiesModal";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import type { BoardReference, BoardScene, BoardShot, ProductionBoard, ShotStep } from "@/lib/production-board";
import type { ProjectBundle, Shot, StudioStage } from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  selectedEpisodeId: string;
  onSelectEpisode: (epId: string) => void;
  onPatchShot: (shot: Shot) => Promise<void>;
  onNavigateStage: (stage: StudioStage) => void;
}

const STEPS: Array<{ id: ShotStep; label: string }> = [
  { id: "frame", label: "Needs a frame" },
  { id: "take", label: "Needs a take" },
  { id: "review", label: "To review" },
  { id: "retake", label: "Retake" },
  { id: "sound", label: "Needs voices" },
  { id: "done", label: "Done" },
];
const STEP_LABEL = Object.fromEntries(STEPS.map((s) => [s.id, s.label])) as Record<ShotStep, string>;

const STEP_STYLE: Record<ShotStep, string> = {
  frame: "text-[#5E5C55]",
  take: "text-[#5E5C55]",
  review: "text-amber-700",
  retake: "text-[#C84B31]",
  sound: "text-[#5E5C55]",
  done: "text-emerald-700",
};

type Preview = { src: string; title: string };

function ReferenceThumb({ item, onOpen }: { item: BoardReference; onOpen: (p: Preview) => void }) {
  const Icon = item.kind === "cast" ? User : item.kind === "set" ? ImageIcon : Box;
  const src = item.image ? mediaUrl(item.image) : undefined;
  return (
    <li className="w-16">
      {src ? (
        <button
          type="button"
          onClick={() => onOpen({ src, title: item.name })}
          className="block h-16 w-16 overflow-hidden rounded-md border border-[#E5E2DA] hover:border-[#161614]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={item.name} loading="lazy" className="h-full w-full object-cover object-top" />
        </button>
      ) : (
        <div
          title="No reference picture yet"
          className="flex h-16 w-16 items-center justify-center rounded-md border border-dashed border-[#CBC7BC] text-[#8A877E]"
        >
          <Icon className="h-4 w-4" aria-hidden />
        </div>
      )}
      <div className="mt-1 truncate text-[11px] text-[#5E5C55]" title={item.name}>
        {item.name}
      </div>
    </li>
  );
}

function ShotCard({
  shot,
  portrait,
  onReview,
  onOpen,
  onNavigateStage,
}: {
  shot: BoardShot;
  portrait: boolean;
  onReview: () => void;
  onOpen: (p: Preview) => void;
  onNavigateStage: (stage: StudioStage) => void;
}) {
  const frame = shot.frame ? mediaUrl(shot.frame) : undefined;
  const layout = shot.layout ? mediaUrl(shot.layout) : undefined;
  const openMain = shot.take ? onReview : () => onNavigateStage(shot.frame ? "production" : "storyboard");
  return (
    <li className="flex flex-col overflow-hidden rounded-lg border border-[#E5E2DA] bg-white">
      <button
        type="button"
        onClick={openMain}
        aria-label={`Shot ${shot.shotNumber}: ${shot.take ? "watch the take" : STEP_LABEL[shot.next]}`}
        className={`group relative block w-full bg-[#0B0C0E] ${portrait ? "aspect-[9/16]" : "aspect-video"}`}
      >
        {frame ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={frame} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center text-[#8A877E]">
            {shot.take ? <Film className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}
          </span>
        )}
        {shot.take && (
          <span className="absolute bottom-2 right-2 rounded-full bg-black/75 p-1.5 text-white group-hover:bg-[#C84B31]">
            <Play className="h-3 w-3" />
          </span>
        )}
      </button>
      <div className="flex flex-1 flex-col gap-1.5 p-2.5 text-xs">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-semibold text-[#161614]">Shot {shot.shotNumber}</span>
          <span className={`font-semibold ${STEP_STYLE[shot.next]}`}>{STEP_LABEL[shot.next]}</span>
        </div>
        <div className="text-[11px] text-[#5E5C55]">
          {shot.shotType}, {shot.cameraMove.toLowerCase()}, {Math.round(shot.durationSec * 10) / 10}s
        </div>
        <p className="line-clamp-2 text-[11px] leading-relaxed text-[#5E5C55]" title={shot.action}>
          {shot.action}
        </p>
        {shot.review === "retake" && shot.note && <p className="text-[11px] text-[#C84B31]">Note: {shot.note}</p>}
        {shot.reviewOutdated && shot.take && (
          <p className="text-[11px] text-amber-700">New take since the last verdict</p>
        )}
        {layout && (
          <button
            type="button"
            onClick={() => onOpen({ src: layout, title: `Shot ${shot.shotNumber}, 3D layout` })}
            className="mt-auto inline-flex items-center gap-1 self-start pt-1 text-[11px] font-semibold text-[#161614] underline-offset-2 hover:underline"
          >
            <Box className="h-3 w-3" /> 3D layout
          </button>
        )}
      </div>
    </li>
  );
}

export function ProductionBoardStage({
  bundle,
  selectedEpisodeId,
  onSelectEpisode,
  onPatchShot,
  onNavigateStage,
}: Props) {
  const projectId = bundle.project.id;
  const episode = bundle.episodes.find((e) => e.id === selectedEpisodeId);
  const [board, setBoard] = useState<ProductionBoard | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ShotStep | null>(null);
  const [dailiesShotId, setDailiesShotId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const boardUrl = `/api/projects/${projectId}/production-board`;

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!selectedEpisodeId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${boardUrl}?episodeId=${encodeURIComponent(selectedEpisodeId)}`, {
          cache: "no-store",
          signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setBoard(data as ProductionBoard);
      } catch (err) {
        if (signal?.aborted) return;
        setError((err instanceof Error && err.message) || "The board could not be loaded.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [boardUrl, selectedEpisodeId]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    setFilter(null);
    void load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  const current = board?.episodeId === selectedEpisodeId ? board : null;
  const counts = useMemo(() => {
    const out: Partial<Record<ShotStep, number>> = {};
    for (const scene of current?.scenes || []) {
      for (const s of scene.shots) out[s.next] = (out[s.next] || 0) + 1;
    }
    return out;
  }, [current]);

  const scenes: BoardScene[] = useMemo(() => {
    if (!current || !filter) return current?.scenes || [];
    return current.scenes
      .map((s) => ({ ...s, shots: s.shots.filter((x) => x.next === filter) }))
      .filter((s) => s.shots.length > 0);
  }, [current, filter]);

  const setLayout = async (sceneId: string, folder: string) => {
    setError(null);
    const res = await fetch(boardUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "layout", sceneId, folder: folder || null }),
    }).catch(() => null);
    if (!res?.ok) setError("The 3D layout could not be saved. Try again.");
    await load();
  };

  const firstToReview = current?.scenes.flatMap((s) => s.shots).find((s) => s.next === "review");
  const portrait = bundle.project.aspectRatio === "9:16";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-editorial text-2xl text-[#161614]">Production Board</h2>
          <p className="mt-1 max-w-2xl text-sm text-[#5E5C55]">
            Every scene and shot of this part, from reference art to master, with the next step for each one.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Part"
            value={selectedEpisodeId}
            onChange={(e) => onSelectEpisode(e.target.value)}
            className="max-w-[260px] truncate rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#161614]"
          >
            {bundle.episodes.map((ep) => (
              <option key={ep.id} value={ep.id}>
                Part {ep.episodeNumber}: {ep.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => load()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
          <button
            type="button"
            disabled={!firstToReview}
            onClick={() => firstToReview && setDailiesShotId(firstToReview.id)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AE3D26] disabled:opacity-40"
          >
            <Clapperboard className="h-3.5 w-3.5" />
            {counts.review ? `Review ${counts.review} take${counts.review === 1 ? "" : "s"}` : "Nothing to review"}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-4 py-3 text-xs text-[#9E2A1C]">
          {error}
        </div>
      )}

      {!current ? (
        !error && (
          <div className="flex items-center gap-2 py-12 text-xs text-[#5E5C55]">
            <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" /> Checking every shot and its files
          </div>
        )
      ) : (
        <>
          <DepartmentStrip
            departments={current.departments}
            onOpen={(stage) => {
              if (stage !== "board") onNavigateStage(stage);
              else setFilter("review");
            }}
          />

          {current.scenes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBC7BC] px-6 py-12 text-center text-sm text-[#5E5C55]">
              This part has no scenes yet.{" "}
              <button
                type="button"
                onClick={() => onNavigateStage("storyboard")}
                className="font-semibold text-[#C84B31] hover:underline"
              >
                Break it down in Storyboard
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Show shots by next step">
              {[{ id: null, label: "All shots" }, ...STEPS].map((s) => {
                const n = s.id ? counts[s.id] || 0 : current.scenes.reduce((sum, x) => sum + x.shots.length, 0);
                return (
                  <button
                    key={s.label}
                    type="button"
                    aria-pressed={filter === s.id}
                    disabled={n === 0}
                    onClick={() => setFilter(s.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium disabled:opacity-40 ${
                      filter === s.id
                        ? "border-[#161614] bg-[#161614] text-white"
                        : "border-[#E5E2DA] bg-white text-[#161614] hover:border-[#161614]"
                    }`}
                  >
                    {s.label} <span className="font-mono">{n}</span>
                  </button>
                );
              })}
            </div>
          )}

          {filter && scenes.length === 0 && (
            <p className="py-6 text-sm text-[#5E5C55]">No shots are at this step now.</p>
          )}

          {scenes.map((scene) => (
            <section key={scene.id} className="border-t border-[#E5E2DA] pt-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#161614]">
                  Scene {scene.sceneNumber}. {scene.heading}
                </h3>
                <span className="text-xs text-[#5E5C55]">
                  {scene.shots.length} shot{scene.shots.length === 1 ? "" : "s"},{" "}
                  {Math.round(scene.shots.reduce((n, s) => n + s.durationSec, 0))}s
                </span>
              </div>
              <div className="mt-4 grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
                <div className="space-y-4">
                  <div>
                    <h4 className="mb-2 text-xs font-semibold text-[#5E5C55]">Reference pack</h4>
                    {scene.references.length > 0 ? (
                      <ul className="flex flex-wrap gap-2">
                        {scene.references.map((r) => (
                          <ReferenceThumb key={r.id} item={r} onOpen={setPreview} />
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-[#5E5C55]">No cast, set or prop is linked to this scene.</p>
                    )}
                  </div>
                  <label className="block text-xs font-semibold text-[#5E5C55]">
                    3D layout
                    <select
                      value={scene.layoutFolder || ""}
                      onChange={(e) => setLayout(scene.id, e.target.value)}
                      disabled={current.layoutFolders.length === 0}
                      className="mt-1.5 w-full rounded-md border border-[#E5E2DA] bg-white px-2 py-1.5 text-xs font-normal text-[#161614] disabled:opacity-60"
                    >
                      <option value="">{current.layoutFolders.length === 0 ? "No layouts yet" : "None"}</option>
                      {current.layoutFolders.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <ul
                  className={`grid content-start gap-3 ${
                    portrait ? "grid-cols-2 sm:grid-cols-4 2xl:grid-cols-6" : "sm:grid-cols-2 xl:grid-cols-4"
                  }`}
                >
                  {scene.shots.map((shot) => (
                    <ShotCard
                      key={shot.id}
                      shot={shot}
                      portrait={portrait}
                      onReview={() => setDailiesShotId(shot.id)}
                      onOpen={setPreview}
                      onNavigateStage={onNavigateStage}
                    />
                  ))}
                </ul>
              </div>
            </section>
          ))}
        </>
      )}

      <DirectorDailiesModal
        open={Boolean(dailiesShotId)}
        onClose={() => {
          setDailiesShotId(null);
          void load();
        }}
        projectId={projectId}
        episodeId={selectedEpisodeId}
        episodeTitle={episode ? `Part ${episode.episodeNumber}: ${episode.title}` : "Dailies"}
        scenes={bundle.scenes.filter((s) => s.episodeId === selectedEpisodeId)}
        shots={bundle.shots.filter((s) => s.episodeId === selectedEpisodeId)}
        initialShotId={dailiesShotId}
        onPatchShot={onPatchShot}
      />
      <MediaPreviewModal
        open={Boolean(preview)}
        src={preview?.src}
        title={preview?.title}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}
