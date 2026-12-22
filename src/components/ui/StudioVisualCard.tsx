"use client";

import { useRef } from "react";
import { Film, Image as ImageIcon } from "lucide-react";
import { localStudioMediaUrl } from "@/lib/studio-visual-atlas";

interface StudioVisualMediaProps {
  r2Key?: string;
  videoR2Key?: string;
  motionClass?: string;
  alt: string;
  heightClass?: string;
  hudBadge?: string;
  rightBadge?: string;
  hudKind?: "eq" | "sheen" | "split" | "hud" | "pulse";
  accentHex?: string;
}

export function StudioVisualMedia({
  r2Key,
  videoR2Key,
  motionClass = "mt-anim-push",
  alt,
  heightClass = "h-28",
  hudBadge,
  rightBadge,
  hudKind,
  accentHex,
}: StudioVisualMediaProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgSrc = r2Key ? localStudioMediaUrl(r2Key) : "";
  const vidSrc = videoR2Key ? localStudioMediaUrl(videoR2Key) : "";

  const effectiveMotion = hudKind === "sheen" ? "mt-anim-sheen" : motionClass;

  const handleMouseEnter = () => {
    const v = videoRef.current;
    if (v) {
      v.play().catch(() => {});
    }
  };

  const handleMouseLeave = () => {
    const v = videoRef.current;
    if (v) {
      v.pause();
    }
  };

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`mt-visual-frame ${effectiveMotion} ${heightClass} w-full`}
      style={accentHex ? { borderBottom: `2px solid ${accentHex}` } : undefined}
    >
      {imgSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imgSrc} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#191d26] to-[#0d1016] text-white/60">
          <ImageIcon className="h-6 w-6" />
        </div>
      )}

      {vidSrc && (
        <video
          ref={videoRef}
          src={vidSrc}
          poster={imgSrc || undefined}
          muted
          loop
          playsInline
          preload="none"
          className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 hover:opacity-100"
          onPlay={(e) => {
            e.currentTarget.style.opacity = "1";
          }}
          onPause={(e) => {
            e.currentTarget.style.opacity = "0";
          }}
        />
      )}

      <div className="mt-visual-vignette" />

      {hudKind === "split" && <div className="mt-ab-wipe" />}

      {(hudBadge || hudKind === "eq" || rightBadge || vidSrc) && (
        <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {hudBadge && (
              <span className="mt-hud-pill truncate rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider">
                {hudBadge}
              </span>
            )}
            {hudKind === "eq" && (
              <span className="mt-hud-pill inline-flex items-center gap-1 rounded-full px-2 py-0.5">
                <span className="mt-eq-bars" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </span>
                <span className="font-mono text-[9px] font-bold">BPM</span>
              </span>
            )}
          </div>
          {(rightBadge || vidSrc) && (
            <span className="mt-hud-pill inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold">
              {vidSrc && <Film className="h-2.5 w-2.5 text-[#F2C36B]" />}
              {rightBadge || (vidSrc ? "HOVER CLIP" : "")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
