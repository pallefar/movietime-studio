"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type ThemeMode = "light" | "dark";

function readInitialTheme(): ThemeMode {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "dark" || attr === "light") return attr;
  }
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem("mt_theme");
      if (saved === "dark" || saved === "light") return saved;
    } catch {
      // ignore storage errors
    }
  }
  return "light";
}

function applyTheme(mode: ThemeMode) {
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.classList.add("mt-theme-switching");
    root.setAttribute("data-theme", mode);
    void root.offsetHeight;
    requestAnimationFrame(() => root.classList.remove("mt-theme-switching"));
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem("mt_theme", mode);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent("mt-theme-change", { detail: mode }));
  }
}

/** Bespoke geometric 2.39:1 anamorphic cinema frame enclosing an architectural M aperture prism. */
export function MovieTimeCrest({
  size = 30,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect x="1.5" y="1.5" width="33" height="33" rx="8.5" fill="#161513" stroke="#A17525" strokeOpacity="0.5" strokeWidth="1.2" />
      <rect x="6" y="9" width="24" height="18" rx="2.5" stroke="#DFBC75" strokeOpacity="0.55" strokeWidth="1.2" />
      <path
        d="M9.5 23.5V12.5L15 19.5L18 15.2L21 19.5L26.5 12.5V23.5"
        stroke="#F3EFE6"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="11.5" r="1.6" fill="#C84B31" />
    </svg>
  );
}

/** Segmented Editorial Light / Obsidian Dark theme switcher shared across Studio routes. */
export function ThemeToggle({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setTheme(readInitialTheme());

    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<ThemeMode>).detail;
      if (detail === "light" || detail === "dark") setTheme(detail);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "mt_theme" && (e.newValue === "light" || e.newValue === "dark")) {
        document.documentElement.setAttribute("data-theme", e.newValue);
        setTheme(e.newValue);
      }
    };
    window.addEventListener("mt-theme-change", onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("mt-theme-change", onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const current: ThemeMode = mounted ? theme : "light";

  const selectMode = (next: ThemeMode) => {
    setTheme(next);
    applyTheme(next);
  };

  return (
    <div
      role="group"
      aria-label="Theme Switcher"
      className={`mt-theme-pill inline-flex items-center rounded-full border border-[#E5E2DA] bg-[#EFECE6] p-0.5 ${className}`}
    >
      <button
        type="button"
        onClick={() => selectMode("light")}
        aria-pressed={current === "light"}
        title="Editorial Atelier (Light)"
        className={`inline-flex items-center gap-1 rounded-full font-semibold transition-colors ${
          compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
        } ${
          current === "light"
            ? "bg-white text-[#161614] shadow-2xs"
            : "text-[#5E5C55] hover:text-[#161614]"
        }`}
      >
        <Sun className="h-3 w-3 shrink-0" />
        {!compact && <span>Light</span>}
      </button>
      <button
        type="button"
        onClick={() => selectMode("dark")}
        aria-pressed={current === "dark"}
        title="Obsidian Screening Room (Dark)"
        className={`inline-flex items-center gap-1 rounded-full font-semibold transition-colors ${
          compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
        } ${
          current === "dark"
            ? "bg-[#161614] text-[#F3EFE6] shadow-2xs"
            : "text-[#5E5C55] hover:text-[#161614]"
        }`}
      >
        <Moon className="h-3 w-3 shrink-0" />
        {!compact && <span>Dark</span>}
      </button>
    </div>
  );
}
