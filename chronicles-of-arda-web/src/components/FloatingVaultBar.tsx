"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SITE } from "@/lib/content";
import { Sparkles, X, Play } from "lucide-react";

const DISMISS_KEY = "coa_floating_bar_dismissed_v1";

export function FloatingVaultBar() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      const ts = Number(window.localStorage.getItem(DISMISS_KEY) || "0");
      if (Date.now() - ts > 7 * 86400000) {
        setDismissed(false);
      }
    } catch {
      setDismissed(false);
    }
  }, []);

  useEffect(() => {
    if (dismissed) return;
    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 1);
      const ratio = window.scrollY / maxScroll;
      setVisible(ratio > 0.35);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [dismissed]);

  if (dismissed || !visible) return null;

  const close = () => {
    setDismissed(true);
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-3xl animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#C8A15A]/55 bg-[#100E0B]/95 px-5 py-3 shadow-[0_18px_45px_rgba(0,0,0,0.8)] backdrop-blur-md">
        <div className="flex items-center gap-2.5 font-book text-sm text-[#F1E9DA]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#E7CA88]" />
          <span>
            <strong className="font-serif-display text-[11px] uppercase tracking-[0.16em] text-[#E7CA88]">
              Collector&apos;s Folio:
            </strong>{" "}
            Unseal the 17-Page Illustrated Art Book + Enter our 1K Hoodie &amp; Necklace Giveaway
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/giveaway"
            className="bg-[#C8A15A] px-3.5 py-1.5 font-serif-display text-[10px] font-bold uppercase tracking-[0.14em] text-[#080706] transition hover:bg-[#E7CA88]"
          >
            Enter Free →
          </Link>
          <a
            href={SITE.youtubeSubscribe}
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1 border border-[#C8A15A]/45 px-2.5 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.14em] text-[#E7CA88] hover:bg-[#1B1711] sm:inline-flex"
          >
            <Play className="h-3 w-3 fill-current" /> Subscribe
          </a>
          <button
            type="button"
            onClick={close}
            aria-label="Dismiss banner"
            className="p-1 text-[#8A8070] hover:text-[#F1E9DA]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
