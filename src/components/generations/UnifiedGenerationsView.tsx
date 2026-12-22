"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Cpu,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import type {
  GeneratedAssetDto,
  QueueItemDto,
} from "@/app/api/generation-queue/route";
import type { GenerationSummaryDto } from "@/components/ui/GenerationQueueBanner";

interface GenerationQueuePayload {
  ok: boolean;
  projectId: string;
  summary: GenerationSummaryDto;
  beingGenerated: QueueItemDto[];
  generatedAssets: GeneratedAssetDto[];
  workers: Array<Record<string, unknown>>;
}

interface Props {
  projectId?: string;
}

const CATEGORIES = [
  "All",
  "Videos",
  "Images & Keyframes",
  "Cinema Studio",
  "C++ & ComfyUI",
  "Series Videos",
  "Viral Trends",
  "Music Videos",
  "Cast & Portraits",
  "Cloud R2 Vault",
];

function formatBytes(bytes: number): string {
  if (!bytes) return "Cloud Asset";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function UnifiedGenerationsView({ projectId }: Props) {
  const [data, setData] = useState<GenerationQueuePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"all" | "active" | "generated">("all");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<GeneratedAssetDto | null>(null);

  const fetchQueue = useCallback(
    async (fresh = false) => {
      try {
        const params = new URLSearchParams();
        if (projectId) params.set("projectId", projectId);
        if (fresh) params.set("fresh", "1");
        const q = params.toString();
        const res = await fetch(`/api/generation-queue${q ? `?${q}` : ""}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = (await res.json()) as GenerationQueuePayload;
        if (json?.ok) setData(json);
      } finally {
        setLoading(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    fetchQueue(false);
    const t = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchQueue(false);
    }, 6000);
    return () => clearInterval(t);
  }, [fetchQueue]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewAsset(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleJobAction = async (jobId: string, action: "cancel" | "retry" | "boost") => {
    setActionBusyId(jobId);
    try {
      await fetch("/api/generation-queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, action }),
      });
      await fetchQueue(true);
    } finally {
      setActionBusyId(null);
    }
  };

  const activeRunning = useMemo(
    () => (data?.beingGenerated || []).filter((x) => x.status === "running"),
    [data]
  );
  const waitingQueued = useMemo(
    () => (data?.beingGenerated || []).filter((x) => x.status === "queued"),
    [data]
  );
  const failedItems = useMemo(
    () => (data?.beingGenerated || []).filter((x) => x.status === "failed"),
    [data]
  );

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (data?.generatedAssets || []).filter((a) => {
      if (categoryFilter === "Videos" && a.kind !== "video") return false;
      if (categoryFilter === "Images & Keyframes" && a.kind !== "image") return false;
      if (
        categoryFilter !== "All" &&
        categoryFilter !== "Videos" &&
        categoryFilter !== "Images & Keyframes" &&
        a.category !== categoryFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${a.title} ${a.category} ${a.relPath} ${a.kind}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, categoryFilter, searchQuery]);

  const effectiveProjectId = projectId || data?.projectId || "5c5af5a5-878c-466f-b648-4421502771f7";
  const summary = data?.summary;

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-6 lg:px-6 space-y-6">
      {/* Header & Top Action Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[#E5E2DA] bg-white p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Link
              href={`/projects/${effectiveProjectId}?stage=cinema_studio`}
              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Project Studio
            </Link>
            <span className="rounded-full bg-[#C84B31]/12 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#C84B31]">
              Live Generation Command Center
            </span>
          </div>
          <h1 className="font-editorial text-2xl font-medium text-[#161614] sm:text-3xl">
            All Being Generated &amp; All Generated Media
          </h1>
          <p className="mt-1 text-sm text-[#5E5C55]">
            Watch active GPU Companion &amp; Cloud renders in real time, manage waiting queue jobs, and browse every generated video and keyframe across your studio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchQueue(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Live
          </button>
          <Link
            href="/fleet"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] px-3 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
          >
            <Cpu className="h-3.5 w-3.5 text-[#C84B31]" /> GPU Fleet
          </Link>
          <Link
            href={`/projects/${effectiveProjectId}?stage=cinema_studio`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C84B31] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#AE3D26]"
          >
            <Sparkles className="h-3.5 w-3.5" /> New Generation
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
          <div className="flex items-center justify-between font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#8A877E]">
            <span>Being Generated</span>
            <Activity className="h-3.5 w-3.5 text-[#C84B31]" />
          </div>
          <div className="mt-1.5 font-editorial text-3xl text-[#161614] tabular-nums">
            {summary?.runningCount ?? 0}
          </div>
          <div className="mt-1 text-xs text-[#5E5C55]">
            {summary?.onlineWorkersCount ?? 0} / {summary?.totalWorkersCount ?? 0} GPU workers online
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
          <div className="flex items-center justify-between font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#8A877E]">
            <span>Waiting in Queue</span>
            <Layers className="h-3.5 w-3.5 text-[#A17525]" />
          </div>
          <div className="mt-1.5 font-editorial text-3xl text-[#161614] tabular-nums">
            {summary?.queuedCount ?? 0}
          </div>
          <div className="mt-1 text-xs text-[#5E5C55]">
            {summary?.failedCount ? `${summary.failedCount} failed (retryable)` : "Pull-queue healthy"}
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
          <div className="flex items-center justify-between font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#8A877E]">
            <span>All Generated Media</span>
            <Film className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="mt-1.5 font-editorial text-3xl text-[#161614] tabular-nums">
            {(summary?.totalGeneratedCount ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[#5E5C55]">
            {summary?.videosCount ?? 0} videos · {summary?.imagesCount ?? 0} images local
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
          <div className="flex items-center justify-between font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#8A877E]">
            <span>Completed Cloud Jobs</span>
            <Zap className="h-3.5 w-3.5 text-[#A17525]" />
          </div>
          <div className="mt-1.5 font-editorial text-3xl text-[#161614] tabular-nums">
            {(summary?.completedJobsCount ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-[#5E5C55]">
            Synced across Mac, RTX 3090 &amp; R2
          </div>
        </div>
      </div>

      {/* Sub-View Mode Switch */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["all", "All (Being Generated + Generated)"],
            ["active", `Being Generated & Queued (${(summary?.runningCount ?? 0) + (summary?.queuedCount ?? 0)})`],
            ["generated", `All Generated Media (${(summary?.totalGeneratedCount ?? 0).toLocaleString()})`],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => setViewMode(mode)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
              viewMode === mode
                ? "bg-[#C84B31] text-white"
                : "border border-[#E5E2DA] bg-white text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* SECTION 1: ALL BEING GENERATED & QUEUED */}
      {viewMode !== "generated" && (
        <section
          id="being-generated"
          className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl font-medium text-[#161614]">
                Being Generated Right Now &amp; Queue
              </h2>
              <p className="text-xs text-[#5E5C55]">
                Auto-refreshes every 6 seconds from Mac Companion (:8789), LAN GPU workers, and Cloud D1 pull-queue.
              </p>
            </div>
            <span className="rounded-full bg-[#C84B31]/12 px-3 py-1 font-mono text-[11px] font-semibold text-[#C84B31]">
              {activeRunning.length} Running · {waitingQueued.length} Queued
            </span>
          </div>

          {activeRunning.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {activeRunning.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3.5 rounded-xl border border-[#C84B31]/40 bg-[#FDF6F4] p-4"
                >
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt=""
                      className="h-16 w-24 shrink-0 rounded-lg border border-[#E5E2DA] object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#C84B31] text-white">
                      <Loader2 className="h-5 w-5 animate-spin" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="truncate text-sm text-[#161614]">{item.title}</strong>
                      <span className="shrink-0 rounded-full bg-[#C84B31] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                        {item.progressPct}%
                      </span>
                    </div>
                    <div className="mt-1 truncate text-xs text-[#5E5C55]">
                      {item.workerName} · {item.targetBackend} ·{" "}
                      <span className="font-mono text-[#A17525]">{item.stepLabel}</span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5E2DA]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#C84B31] via-[#D99B38] to-emerald-600 transition-[width] duration-500"
                        style={{ width: `${item.progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] px-4 py-3 text-xs text-[#5E5C55]">
              No GPU renders are running at this second. Launch a shot from{" "}
              <Link
                href={`/projects/${effectiveProjectId}?stage=cinema_studio`}
                className="font-semibold text-[#C84B31] hover:underline"
              >
                Cinema Studio
              </Link>
              ,{" "}
              <Link
                href={`/projects/${effectiveProjectId}?stage=trends`}
                className="font-semibold text-[#C84B31] hover:underline"
              >
                Viral Trends
              </Link>
              , or{" "}
              <Link
                href={`/projects/${effectiveProjectId}?stage=storyboard`}
                className="font-semibold text-[#C84B31] hover:underline"
              >
                Storyboard
              </Link>
              .
            </div>
          )}

          {(waitingQueued.length > 0 || failedItems.length > 0) && (
            <div className="overflow-x-auto rounded-lg border border-[#E5E2DA]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E2DA] bg-[#FAF9F5] font-mono text-[10px] uppercase tracking-wider text-[#8A877E]">
                  <tr>
                    <th className="px-3.5 py-2.5">Queued / Failed Job</th>
                    <th className="px-3.5 py-2.5">Target Node</th>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="px-3.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2DA]">
                  {[...waitingQueued, ...failedItems].map((job) => (
                    <tr key={job.id} className="hover:bg-[#FAF9F5]">
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-[#161614]">{job.title}</div>
                        <div className="truncate max-w-xl text-[11px] text-[#5E5C55]">
                          {job.kind} · Priority {job.priority} · {job.prompt || job.error || "Waiting in queue"}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#5E5C55]">
                        {job.targetBackend}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                            job.status === "failed"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {job.status}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {job.canBoost && (
                            <button
                              type="button"
                              disabled={actionBusyId === job.id}
                              onClick={() => handleJobAction(job.id, "boost")}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] font-semibold text-[#161614] hover:border-[#C84B31]"
                            >
                              <Zap className="h-3 w-3 text-[#C84B31]" /> Boost
                            </button>
                          )}
                          {job.canRetry && (
                            <button
                              type="button"
                              disabled={actionBusyId === job.id}
                              onClick={() => handleJobAction(job.id, "retry")}
                              className="inline-flex items-center gap-1 rounded-md bg-[#C84B31] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#AE3D26]"
                            >
                              <RotateCcw className="h-3 w-3" /> Retry
                            </button>
                          )}
                          {job.canCancel && (
                            <button
                              type="button"
                              disabled={actionBusyId === job.id}
                              onClick={() => handleJobAction(job.id, "cancel")}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2 py-1 text-[11px] font-semibold text-[#5E5C55] hover:border-red-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3 w-3" /> Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: ALL GENERATED MEDIA GALLERY */}
      {viewMode !== "active" && (
        <section
          id="all-generated"
          className="rounded-xl border border-[#E5E2DA] bg-white p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-xl font-medium text-[#161614]">
                All Generated Videos, Keyframes &amp; Outputs
              </h2>
              <p className="text-xs text-[#5E5C55]">
                Showing {filteredAssets.length} newest assets across Cinema Studio, Series Shots, Trends, C++/ComfyUI &amp; Cloud R2.
              </p>
            </div>
            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#8A877E]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search shots, trends, cinema..."
                aria-label="Search generated media"
                className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] py-1.5 pl-8 pr-3 text-xs text-[#161614] placeholder:text-[#8A877E] focus:border-[#C84B31] focus:outline-none"
              />
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  categoryFilter === cat
                    ? "bg-[#C84B31] text-white"
                    : "border border-[#E5E2DA] bg-[#FAF9F5] text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredAssets.length === 0 ? (
            <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-6 text-center text-xs text-[#5E5C55]">
              No generated assets match your current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#E5E2DA] bg-[#FAF9F5] transition hover:border-[#C84B31]"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setPreviewAsset(asset)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setPreviewAsset(asset);
                      }
                    }}
                    className="relative aspect-video w-full cursor-pointer overflow-hidden bg-black"
                  >
                    {asset.kind === "video" ? (
                      <video
                        src={asset.url}
                        preload={asset.fromCloud ? "none" : "metadata"}
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : asset.kind === "image" ? (
                      <img
                        src={asset.url}
                        alt={asset.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-zinc-900 font-mono text-xs text-amber-300">
                        {asset.kind.toUpperCase()}
                      </div>
                    )}

                    <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {asset.kind === "video" ? (
                          <Play className="h-2.5 w-2.5 fill-current" />
                        ) : (
                          <ImageIcon className="h-2.5 w-2.5" />
                        )}
                        {asset.category}
                      </span>
                    </div>
                    <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/75 px-2 py-0.5 font-mono text-[10px] text-white">
                      {formatBytes(asset.sizeBytes)}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                    <div>
                      <h3 className="truncate text-xs font-semibold text-[#161614]" title={asset.title}>
                        {asset.title}
                      </h3>
                      <div className="mt-0.5 font-mono text-[10px] text-[#8A877E]">
                        {asset.createdAt.slice(0, 16).replace("T", " ")}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewAsset(asset)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#C84B31] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#AE3D26]"
                      >
                        <Play className="h-3 w-3" /> Preview
                      </button>
                      <a
                        href={asset.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
                      >
                        <ExternalLink className="h-3 w-3" /> Open
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Preview Modal */}
      {previewAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setPreviewAsset(null)}
        >
          <div
            className="w-full max-w-4xl overflow-hidden rounded-2xl border border-[#E5E2DA] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#E5E2DA] px-4 py-3">
              <div className="min-w-0">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#A17525]">
                  {previewAsset.category}
                </div>
                <h3 className="truncate text-sm font-semibold text-[#161614]">
                  {previewAsset.title}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewAsset.url}
                  download
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] px-2.5 py-1.5 text-xs font-semibold text-[#161614] hover:border-[#161614]"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewAsset(null)}
                  aria-label="Close preview modal"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] text-[#161614] hover:border-[#161614]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-black p-2">
              {previewAsset.kind === "video" ? (
                <video
                  src={previewAsset.url}
                  controls
                  autoPlay
                  className="max-h-[72vh] w-full rounded-lg"
                />
              ) : (
                <img
                  src={previewAsset.url}
                  alt={previewAsset.title}
                  className="max-h-[72vh] max-w-full rounded-lg object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
