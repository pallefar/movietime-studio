"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Layers, Loader2 } from "lucide-react";

export interface GenerationSummaryDto {
  runningCount: number;
  queuedCount: number;
  failedCount: number;
  completedJobsCount: number;
  totalGeneratedCount: number;
  videosCount: number;
  imagesCount: number;
  onlineWorkersCount: number;
  totalWorkersCount: number;
  headline: string;
  subline: string;
  progressPct: number;
  isGenerating: boolean;
}

let cachedSummary: GenerationSummaryDto | null = null;

interface Props {
  projectId?: string;
  isOnGenerationsPage?: boolean;
  onRefreshClick?: () => void;
}

export function GenerationQueueBanner({
  projectId,
  isOnGenerationsPage = false,
  onRefreshClick,
}: Props) {
  const [summary, setSummary] = useState<GenerationSummaryDto | null>(cachedSummary);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const qp = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
        const res = await fetch(`/api/generation-queue${qp}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { summary?: GenerationSummaryDto };
        if (alive && data?.summary) {
          cachedSummary = data.summary;
          setSummary(data.summary);
        }
      } catch {
        // silent retry on next poll
      }
    };
    load();
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      load();
    }, 6000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [projectId]);

  const targetHref = projectId
    ? `/generations?projectId=${encodeURIComponent(projectId)}`
    : "/generations";

  const isActive = Boolean(summary?.isGenerating);
  const runningCount = summary?.runningCount ?? 0;
  const queuedCount = summary?.queuedCount ?? 0;
  const pct = summary ? summary.progressPct : 0;
  const headline =
    summary?.headline || "Checking active GPU workers, queue jobs & generated assets...";
  const subline =
    summary?.subline || "Syncing Local Companion & Cloud Studio pull-queue";

  const statusBadge =
    runningCount > 0
      ? "GENERATING LIVE"
      : queuedCount > 0
      ? `${queuedCount} QUEUED`
      : "QUEUE READY";

  const innerContent = (
    <div
      className={`group w-full rounded-xl border px-3.5 py-2.5 transition ${
        isActive
          ? "border-[#C84B31]/55 bg-[#FDF6F4] hover:border-[#C84B31]"
          : "border-[#E5E2DA] bg-white hover:border-[#A17525]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-2">
          {runningCount > 0 ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#C84B31]" />
          ) : (
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                queuedCount > 0
                  ? "bg-amber-500"
                  : "bg-emerald-600"
              }`}
            />
          )}
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
              runningCount > 0
                ? "bg-[#C84B31] text-white"
                : queuedCount > 0
                ? "bg-amber-600 text-white"
                : "bg-emerald-700 text-white"
            }`}
          >
            {statusBadge}
          </span>
          <span className="min-w-0 truncate text-xs font-semibold text-[#161614] sm:text-[13px]">
            {headline}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden font-mono text-[11px] text-[#5E5C55] xl:inline tabular-nums">
            {subline}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#C84B31] px-2.5 py-1 text-[11px] font-semibold text-white transition group-hover:bg-[#AE3D26]">
            <Layers className="h-3 w-3" />
            <span>View Generating &amp; Generated</span>
            <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-2.5">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E5E2DA]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#C84B31] via-[#D99B38] to-emerald-600 transition-[width] duration-500"
            style={{ width: `${Math.max(isActive ? 5 : 100, Math.min(100, pct))}%` }}
          />
        </div>
        <span className="min-w-[36px] text-right font-mono text-[11px] font-bold text-[#A17525] tabular-nums">
          {summary ? `${pct}%` : "—"}
        </span>
      </div>
    </div>
  );

  if (isOnGenerationsPage) {
    return (
      <div className="border-b border-[#E5E2DA] bg-[#FAF9F5] px-4 py-2.5 lg:px-6">
        <button
          type="button"
          onClick={() => {
            onRefreshClick?.();
            document.getElementById("being-generated")?.scrollIntoView({ behavior: "smooth" });
          }}
          className="block w-full text-left"
          aria-label="Generation Queue Live Progress — scroll to active jobs"
        >
          {innerContent}
        </button>
      </div>
    );
  }

  return (
    <div className="border-b border-[#E5E2DA] bg-[#FAF9F5] px-4 py-2.5 lg:px-6">
      <Link
        href={targetHref}
        className="block w-full"
        aria-label="Live Generation Queue Progress — click to view all generated and generating jobs"
      >
        {innerContent}
      </Link>
    </div>
  );
}
