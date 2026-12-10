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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C8A253]/60 bg-[#12141B]/95 px-4 py-3 shadow-2xl shadow-black/70 backdrop-blur-md">
        <div className="flex items-center gap-2.5 text-xs">
          <Sparkles className="h-4 w-4 shrink-0 text-[#E8C97A]" />
          <span className="text-[#F4EFE6]">
            <strong className="text-[#E8C97A]">Free Gift:</strong> Download our 17-Page Illustrated First Age Art Book + 10 HD Wallpapers
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/free-guide"
            className="rounded-lg bg-[#C8A253] px-3 py-1.5 text-xs font-bold text-[#0B0C10] transition hover:bg-[#E8C97A]"
          >
            Get Free PDF →
          </Link>
          <a
            href={SITE.youtubeSubscribe}
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1 rounded-lg border border-red-500/40 bg-red-600/15 px-2.5 py-1.5 text-xs font-semibold text-red-100 hover:bg-red-600/25 sm:inline-flex"
          >
            <Play className="h-3 w-3 fill-current" /> Subscribe
          </a>
          <button
            type="button"
            onClick={close}
            aria-label="Dismiss banner"
            className="rounded-md p-1 text-[#8F8B82] hover:bg-[#1E2230] hover:text-[#F4EFE6]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
