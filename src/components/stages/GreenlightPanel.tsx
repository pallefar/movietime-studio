"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { StudioStage } from "@/lib/types";

interface GreenlightCheckItem {
  id: string;
  category: "story" | "cast" | "voices" | "visuals" | "production";
  severity: "pass" | "warning" | "action";
  title: string;
  detail: string;
}

const CATEGORY_TARGET_STAGE: Record<GreenlightCheckItem["category"], StudioStage> = {
  story: "bible",
  cast: "continuity",
  voices: "continuity",
  visuals: "continuity",
  production: "storyboard",
};

interface GreenlightData {
  scorePct: number;
  summary: {
    parts: number;
    actors: number;
    locations: number;
    props: number;
    totalShots: number;
    readyShots: number;
    heroShots: number;
  };
  episodeRuntimes: Array<{
    id: string;
    episodeNumber: number;
    title: string;
    words: number;
    estMin: number;
  }>;
  checks: GreenlightCheckItem[];
}

export function GreenlightPanel({
  projectId,
  refreshKey,
  onNavigateStage,
}: {
  projectId: string;
  refreshKey?: number | string;
  onNavigateStage?: (stage: StudioStage) => void;
}) {
  const [data, setData] = useState<GreenlightData | null>(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/greenlight-audit`);
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, refreshKey]);

  if (!data) return null;

  return (
    <div className="rounded-xl border border-[#E5E2DA] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FDF2F0] text-[#C84B31]">
            <ClipboardCheck className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#161614]">
                Director&apos;s Pre-Production Greenlight Audit
              </h3>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  data.scorePct >= 80
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                {data.scorePct}% Studio Ready
              </span>
            </div>
            <p className="text-xs text-[#5E5C55]">
              {data.summary.parts} Feature Parts · {data.summary.actors} Locked Actors ·{" "}
              {data.summary.locations} Locations · {data.summary.props} Hero Props ·{" "}
              {data.summary.heroShots} Hero Motion Shots
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#161614]"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            Re-Audit
          </button>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-[#5E5C55] hover:text-[#161614]"
          >
            {expanded ? "Collapse" : "Inspect Checklist"}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 grid gap-2.5 md:grid-cols-2">
          {data.checks.map((c) => (
            <div
              key={c.id}
              className="flex items-start justify-between gap-2.5 rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] p-3"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                {c.severity === "pass" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : c.severity === "action" ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#C84B31]" />
                ) : (
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#161614]">
                    {c.title}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#5E5C55]">
                    {c.detail}
                  </p>
                </div>
              </div>
              {c.severity !== "pass" && onNavigateStage && (
                <button
                  type="button"
                  onClick={() => onNavigateStage(CATEGORY_TARGET_STAGE[c.category] || "storyboard")}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-[#E5E2DA] bg-white px-2 py-1 text-[10px] font-semibold text-[#C84B31] hover:border-[#C84B31]"
                >
                  Fix <ArrowRight className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
