"use client";

import { Check } from "lucide-react";
import type { BoardDepartment } from "@/lib/production-board";
import type { StudioStage } from "@/lib/types";

export const DEPARTMENT_STAGE: Record<BoardDepartment["id"], StudioStage> = {
  references: "continuity",
  layout: "motion_guide",
  frames: "storyboard",
  takes: "production",
  dailies: "board",
  sound: "production",
  edit: "timeline",
  master: "release",
};

/** The path from reference art to finished master, in the order the work happens. */
export function DepartmentStrip({
  departments,
  onOpen,
}: {
  departments: BoardDepartment[];
  onOpen: (stage: StudioStage) => void;
}) {
  return (
    <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#E5E2DA] bg-[#E5E2DA] sm:grid-cols-4 xl:grid-cols-8">
      {departments.map((d) => {
        const finished = d.total > 0 && d.done >= d.total;
        const pct = d.total > 0 ? Math.min(100, (d.done / d.total) * 100) : 0;
        const single = d.total === 1 && (d.id === "edit" || d.id === "master");
        return (
          <li key={d.id} className="bg-white">
            <button
              type="button"
              onClick={() => onOpen(DEPARTMENT_STAGE[d.id])}
              className="flex h-full w-full flex-col gap-2 p-3 text-left hover:bg-[#FAF9F6]"
            >
              <span className="flex w-full items-center justify-between text-xs font-semibold text-[#161614]">
                {d.label}
                {finished && <Check className="h-3.5 w-3.5 text-emerald-600" aria-label="Finished" />}
              </span>
              <span className="text-xs text-[#5E5C55]">
                {single ? (
                  finished ? "Ready" : "Not yet"
                ) : d.total === 0 ? (
                  "None needed"
                ) : (
                  <>
                    <span className="font-mono text-sm text-[#161614]">{d.done}</span> of {d.total} {d.unit}
                  </>
                )}
              </span>
              <span className="mt-auto h-1 w-full overflow-hidden rounded-full bg-[#EFECE6]">
                <span
                  className={`block h-full rounded-full ${finished ? "bg-emerald-600" : "bg-[#C84B31]"}`}
                  style={{ width: `${pct}%` }}
                />
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
