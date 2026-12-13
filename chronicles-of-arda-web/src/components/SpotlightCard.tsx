"use client";

import type { PointerEvent, ReactNode } from "react";

function trackLight(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType === "touch" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const card = event.currentTarget;
  const bounds = card.getBoundingClientRect();
  card.style.setProperty("--mx", `${event.clientX - bounds.left}px`);
  card.style.setProperty("--my", `${event.clientY - bounds.top}px`);
}

export function SpotlightCard({
  children,
  className = "",
  sheen = false,
}: {
  children: ReactNode;
  className?: string;
  sheen?: boolean;
}) {
  return (
    <div className={`spotlight-card ${className}`} onPointerMove={trackLight}>
      {children}
      {sheen && <span aria-hidden="true" className="foil-sweep" />}
    </div>
  );
}
