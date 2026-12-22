"use client";

import { Cast, Tv } from "lucide-react";
import { openCastHub } from "@/lib/cast-bridge";

interface CastNowButtonProps {
  youtubeId?: string;
  mode?: "cinema" | "gallery";
  label?: string;
  icon?: "cast" | "tv";
  className?: string;
}

export function CastNowButton({
  youtubeId,
  mode = "cinema",
  label = "Cast to TV",
  icon = "cast",
  className = "",
}: CastNowButtonProps) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openCastHub(youtubeId, mode);
      }}
      className={
        className ||
        "inline-flex items-center gap-1.5 border border-[#C8A15A]/65 bg-[#19140D] px-4 py-2 font-serif-display text-[11px] uppercase tracking-[0.18em] text-[#E7CA88] transition hover:bg-[#C8A15A] hover:text-[#080706]"
      }
    >
      {icon === "tv" ? <Tv className="h-3.5 w-3.5" /> : <Cast className="h-3.5 w-3.5" />}
      <span>{label}</span>
    </button>
  );
}
