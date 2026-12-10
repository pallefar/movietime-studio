"use client";

import { useState } from "react";
import Link from "next/link";
import { SITE } from "@/lib/content";
import { BookOpen, Sparkles, CheckCircle2, Play } from "lucide-react";

interface LeadMagnetStripProps {
  source: string;
  headline?: string;
  subheadline?: string;
  showMerchPill?: boolean;
}

export function LeadMagnetStrip({
  source,
  headline = "Free 17-Page Collector's First Age Art Book + 10 HD Wallpapers",
  subheadline = "Unlock instant download of our widescreen illustrated Silmarillion art book, chronological watch order, and 4K wallpapers.",
  showMerchPill = true,
}: LeadMagnetStripProps) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState<{ pdfUrl: string; wallpapersUrl: string } | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Please enter a valid email");
      setUnlocked({ pdfUrl: data.pdfUrl, wallpapersUrl: data.wallpapersUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unlock pack");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="relative overflow-hidden rounded-2xl border border-[#C8A253]/40 bg-gradient-to-br from-[#161925] via-[#12141B] to-[#0E1016] p-6 md:p-8 shadow-2xl">
      <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#C8A253]/10 blur-3xl" />

      <div className="relative grid items-center gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C8A253]/40 bg-[#C8A253]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#E8C97A]">
            <Sparkles className="h-3.5 w-3.5" />
            Free Collector&apos;s Vault · Instant PDF
          </div>
          <h3 className="font-serif-display mt-3 text-2xl font-bold leading-snug text-[#F4EFE6] md:text-3xl">
            {headline}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[#BEB9AF]">{subheadline}</p>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
            <a
              href={SITE.youtubeSubscribe}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 font-semibold text-red-200 transition hover:bg-red-500/20"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Subscribe on YouTube (1K Milestone!)
            </a>
            {showMerchPill && (
              <Link
                href="/shop"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3042] bg-[#161923] px-3 py-1.5 font-semibold text-[#E8C97A] transition hover:border-[#C8A253]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Explore Official Starlight Merch →
              </Link>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          {!unlocked ? (
            <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-[#252836] bg-[#0B0C10]/85 p-4">
              <div className="text-xs font-semibold text-[#D6D1C6]">
                Enter your email for immediate 1-click download:
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#2C3042] bg-[#12141B] px-3.5 py-2.5 text-sm text-[#F4EFE6] placeholder:text-[#757168] focus:border-[#C8A253] focus:outline-none"
              />
              {error && <div className="text-xs text-red-400">{error}</div>}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#C8A253] py-2.5 text-sm font-bold text-[#0B0C10] transition hover:bg-[#E8C97A] disabled:opacity-50"
              >
                {busy ? "Unlocking Vault..." : "Unlock 17-Page Art Book Free →"}
              </button>
              <div className="text-center text-[11px] text-[#8F8B82]">
                Includes 10 HD desktop wallpapers (.zip) · Zero spam
              </div>
            </form>
          ) : (
            <div className="space-y-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Unlocked Instantly!
              </div>
              <a
                href={unlocked.pdfUrl}
                download
                className="block rounded-xl bg-[#C8A253] py-2.5 text-center text-xs font-bold text-[#0B0C10] transition hover:bg-[#E8C97A]"
              >
                Download 17-Page Collector&apos;s Art Book (PDF)
              </a>
              <a
                href={unlocked.wallpapersUrl}
                download
                className="block rounded-xl border border-[#C8A253]/60 py-2 text-center text-xs font-semibold text-[#E8C97A] transition hover:bg-[#1B1E2A]"
              >
                Download 10 HD Wallpapers (.zip)
              </a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
