"use client";

import { useEffect, useRef } from "react";

export function ChapterReveal({
  children,
  className = "",
  delayMs = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Keep server-rendered content visible at the initial scroll position.
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    el.style.setProperty("--reveal-delay", `${delayMs}ms`);
    el.dataset.reveal = "pending";
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        el.dataset.reveal = "visible";
        observer.disconnect();
      }
    }, { rootMargin: "0px 0px -24px" });
    observer.observe(el);
    return () => {
      observer.disconnect();
      delete el.dataset.reveal;
    };
  }, [delayMs]);

  return <div ref={ref} className={`chapter-reveal ${className}`}>{children}</div>;
}
