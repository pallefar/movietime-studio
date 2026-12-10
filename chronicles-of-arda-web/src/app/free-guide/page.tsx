"use client";

import { useState } from "react";
import Link from "next/link";

export default function FreeGuidePage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState<{ pdfUrl: string; wallpapersUrl: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, source: "free-guide-funnel" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not unlock download");
      setUnlocked({ pdfUrl: data.pdfUrl, wallpapersUrl: data.wallpapersUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-16">
      <div className="grid items-center gap-10 md:grid-cols-2">
        <div>
          <div className="text-xs font-bold tracking-widest text-[#C8A253]">FREE COLLECTOR&apos;S PACK</div>
          <h1 className="font-serif-display mt-2 text-3xl font-bold leading-tight md:text-4xl">
            The Illustrated First Age Compendium + 10 HD Wallpapers
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#CFCAC0]">
            Everything you need to follow J.R.R. Tolkien&apos;s First Age effortlessly: illustrated character profiles (Melkor, Fëanor, Galadriel, Fingolfin, Lúthien, Manwë), chronological watch guide, and 10 high-resolution desktop wallpapers.
          </p>
          <ul className="mt-5 space-y-2 text-xs text-[#D6D1C6]">
            <li>✦ 8-page illustrated PDF field guide (instant download)</li>
            <li>✦ 10 crisp 1080p/4K widescreen wallpapers (.zip)</li>
            <li>✦ Early episode release alerts &amp; VIP merch drops</li>
          </ul>
        </div>

        <div className="rounded-2xl border border-[#C8A253]/40 bg-[#12141B] p-7 shadow-xl">
          {!unlocked ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="font-serif-display text-xl font-bold text-[#E8C97A]">Unlock Instant Download</div>
              <div>
                <label className="mb-1 block text-xs text-[#A6A298]">First Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] px-3.5 py-2.5 text-sm text-[#F4EFE6] focus:border-[#C8A253] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A6A298]">Email Address *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] px-3.5 py-2.5 text-sm text-[#F4EFE6] focus:border-[#C8A253] focus:outline-none"
                />
              </div>
              {error && <div className="text-xs text-red-400">{error}</div>}
              <button
                disabled={busy}
                className="w-full rounded-xl bg-[#C8A253] py-3 text-sm font-bold text-[#0B0C10] hover:bg-[#E8C97A] disabled:opacity-50"
              >
                {busy ? "Unlocking..." : "Send & Unlock Free Pack →"}
              </button>
              <p className="text-center text-[11px] text-[#7E7B73]">Zero spam. Unsubscribe in 1 click anytime.</p>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">✓ Unlocked!</div>
              <h2 className="font-serif-display text-2xl font-bold">Your Collector&apos;s Pack Is Ready</h2>
              <a
                href={unlocked.pdfUrl}
                download
                className="block rounded-xl bg-[#C8A253] py-3 text-center text-sm font-bold text-[#0B0C10] hover:bg-[#E8C97A]"
              >
                Download Illustrated Compendium (PDF)
              </a>
              <a
                href={unlocked.wallpapersUrl}
                download
                className="block rounded-xl border border-[#C8A253]/60 py-3 text-center text-sm font-semibold text-[#E8C97A] hover:bg-[#1B1E2A]"
              >
                Download 10 HD Wallpapers (.zip)
              </a>
              <div className="border-t border-[#252836] pt-4 text-xs text-[#A6A298]">
                Want 48-hour early access to Part III &amp; exclusive 30-min lore explainers?{" "}
                <Link href="/membership" className="font-semibold text-[#E8C97A] underline">
                  Explore Inner Circle Membership →
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
