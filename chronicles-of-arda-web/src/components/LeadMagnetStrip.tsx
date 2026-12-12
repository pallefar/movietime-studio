"use client";

import { useState } from "react";
import Link from "next/link";
import { SITE } from "@/lib/content";
import { CornerFlourishes, WaxSealBadge } from "@/components/TolkienOrnaments";
import { CheckCircle2, Play } from "lucide-react";

interface LeadMagnetStripProps {
  source: string;
  headline?: string;
  subheadline?: string;
  showMerchPill?: boolean;
}

export function LeadMagnetStrip({
  source,
  headline = "Receive the 17-Page Illuminated First Age Art Book",
  subheadline = "A widescreen collector's folio painted straight from The Silmarillion Illustrated — paired with 10 high-resolution desktop plates and early notice of Part V (Beren & Lúthien).",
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
    <section className="folio-frame relative overflow-hidden rounded-sm p-7 md:p-10">
      <CornerFlourishes />
      <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#C8A15A]/10 blur-3xl" />

      <div className="relative grid items-center gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start lg:col-span-7">
          <WaxSealBadge text="Arda Collector's Folio" />
          <div>
            <div className="font-serif-display text-[10px] font-semibold uppercase tracking-[0.26em] text-[#C8A15A]">
              By Invitation of the Chroniclers · Free Collector&apos;s Edition
            </div>
            <h3 className="font-serif-display mt-2 text-2xl font-semibold leading-snug text-[#F1E9DA] md:text-3xl">
              {headline}
            </h3>
            <p className="font-book mt-2.5 text-lg leading-relaxed text-[#C5BAA7]">{subheadline}</p>

            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
              <a
                href={SITE.youtubeSubscribe}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-serif-display text-[11px] uppercase tracking-[0.14em] text-[#E7CA88] transition hover:underline"
              >
                <Play className="h-3 w-3 fill-current" /> Subscribe on YouTube
              </a>
              <Link
                href="/giveaway"
                className="font-serif-display text-[11px] uppercase tracking-[0.14em] text-[#D8CEBC] transition hover:text-[#E7CA88]"
              >
                Enter 1K Merch Giveaway →
              </Link>
              {showMerchPill && (
                <a
                  href={SITE.shopifyStore}
                  target="_blank"
                  rel="noreferrer"
                  className="font-serif-display text-[11px] uppercase tracking-[0.14em] text-[#9A9080] transition hover:text-[#E7CA88]"
                >
                  Visit Treasury →
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          {!unlocked ? (
            <form onSubmit={onSubmit} className="space-y-3 border border-[#2C261D] bg-[#0B0A08]/90 p-5">
              <div className="font-book text-sm italic text-[#C5BAA7]">
                Inscribe your address to unseal the digital folio immediately:
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full border border-[#352E22] bg-[#14110D] px-3.5 py-2.5 text-sm text-[#F1E9DA] placeholder:text-[#787062] focus:border-[#C8A15A] focus:outline-none"
              />
              {error && <div className="text-xs text-rose-400">{error}</div>}
              <button
                type="submit"
                disabled={busy}
                className="w-full bg-[#C8A15A] py-3 font-serif-display text-xs font-bold uppercase tracking-[0.16em] text-[#080706] transition hover:bg-[#E7CA88] disabled:opacity-50"
              >
                {busy ? "Unsealing Folio..." : "Unseal 17-Page Art Book Free →"}
              </button>
              <div className="text-center text-[11px] text-[#7D7567]">
                Includes 10 high-resolution desktop plates (.zip) · Unsubscribe anytime
              </div>
            </form>
          ) : (
            <div className="space-y-3 border border-[#C8A15A]/60 bg-[#12100C] p-5">
              <div className="inline-flex items-center gap-1.5 font-serif-display text-[11px] font-bold uppercase tracking-[0.16em] text-[#E7CA88]">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                The Seal Is Broken — Your Folio Awaits
              </div>
              <a
                href={unlocked.pdfUrl}
                download
                className="block bg-[#C8A15A] py-2.5 text-center font-serif-display text-xs font-bold uppercase tracking-[0.14em] text-[#080706] transition hover:bg-[#E7CA88]"
              >
                Download 17-Page Collector&apos;s Art Book (PDF)
              </a>
              <a
                href={unlocked.wallpapersUrl}
                download
                className="block border border-[#C8A15A]/60 py-2 text-center font-serif-display text-[11px] uppercase tracking-[0.14em] text-[#E7CA88] transition hover:bg-[#1B1711]"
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
