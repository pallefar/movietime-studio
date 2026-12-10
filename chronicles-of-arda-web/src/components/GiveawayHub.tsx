"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SITE } from "@/lib/content";
import { ViralShareBar } from "@/components/ViralShareBar";
import { Gift, CheckCircle2, Sparkles, Play, Trophy, Ticket } from "lucide-react";

const PRIZES = [
  {
    id: "hoodie",
    name: "Heavyweight First Age Hoodie",
    value: "$54 Value · Free Worldwide Shipping",
    image: "/images/merch_hoodie.jpg",
    desc: "Choose Starlight Crest, High King Fingolfin, or Obsidian Crown Hoodie in your exact size.",
  },
  {
    id: "pendant",
    name: "Engraved Starlight Crest Necklace",
    value: "$49 Value · Collector's Keepsake Box",
    image: "/images/merch_pendant.jpg",
    desc: "Antique gold-plated engraved Starlight Crest pendant delivered in a luxury keepsake box.",
  },
  {
    id: "deskmat",
    name: "Two Trees Panoramic Desk Mat + Mug",
    value: "$48 Bundle · Runner-Up Favorite",
    image: "/images/merch_deskmat.jpg",
    desc: "Telperion & Laurelin panoramic gaming/study desk mat paired with our 15oz collector's mug.",
  },
];

const BONUS_TASKS = [
  {
    id: "subscribe",
    label: "Subscribe to @ChroniclesOfArdaTV on YouTube",
    points: 3,
    href: SITE.youtubeSubscribe,
    external: true,
    cta: "Open YouTube →",
  },
  {
    id: "languages",
    label: "Try 1 lesson in the 8-Language Middle-earth Academy",
    points: 2,
    href: "/languages",
    external: false,
    cta: "Try Elvish →",
  },
  {
    id: "games",
    label: "Play today's Arda-dle or Great House Quiz",
    points: 2,
    href: "/games",
    external: false,
    cta: "Play Now →",
  },
  {
    id: "share",
    label: "Share this Giveaway with a fellow Tolkien fan",
    points: 2,
    href: "#share-giveaway",
    external: false,
    cta: "Share Below ↓",
  },
];

export function GiveawayHub() {
  const [prizeChoice, setPrizeChoice] = useState("hoodie");
  const [email, setEmail] = useState("");
  const [youtubeHandle, setYoutubeHandle] = useState("");
  const [bonusActions, setBonusActions] = useState<string[]>(["subscribe"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    entries: number;
    pdfUrl: string;
    wallpapersUrl: string;
  } | null>(null);
  const [stats, setStats] = useState<{ entrants: number; tickets: number } | null>(null);

  useEffect(() => {
    fetch("/api/giveaway")
      .then((r) => r.json())
      .then((d) => {
        if (d && d.ok) setStats({ entrants: d.entrants, tickets: d.tickets });
      })
      .catch(() => null);
  }, []);

  const toggleBonus = (id: string) => {
    setBonusActions((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const potentialTickets =
    1 +
    BONUS_TASKS.filter((t) => bonusActions.includes(t.id)).reduce((sum, t) => sum + t.points, 0);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/giveaway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, youtubeHandle, prizeChoice, bonusActions }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit entry");
      setSubmitted({
        entries: data.entries,
        pdfUrl: data.pdfUrl,
        wallpapersUrl: data.wallpapersUrl,
      });
      setStats((prev) =>
        prev
          ? { entrants: prev.entrants + 1, tickets: prev.tickets + data.entries }
          : { entrants: 1, tickets: data.entries }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record entry");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Live Milestone Banner */}
      <div className="grid gap-4 rounded-2xl border border-[#C8A253]/50 bg-gradient-to-r from-[#191D2C] via-[#12141B] to-[#1A1610] p-6 sm:grid-cols-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#C8A253]/20 text-[#E8C97A]">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#C8A253]">Milestone Draw</div>
            <div className="font-serif-display text-lg font-bold text-[#F4EFE6]">At 1,000 YouTube Subs</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">Guaranteed Gift</div>
            <div className="font-serif-display text-lg font-bold text-[#F4EFE6]">17-Page Art Book Free</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
            <Ticket className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-sky-300">Max Tickets / Fan</div>
            <div className="font-serif-display text-lg font-bold text-[#F4EFE6]">
              Up to 10 Entries {stats && stats.entrants > 0 ? `(${stats.entrants} joined)` : ""}
            </div>
          </div>
        </div>
      </div>

      {/* Prize Picker */}
      <section>
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A253]">
          Step 1 · Choose Your Preferred Grand Prize (Free Worldwide Shipping)
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {PRIZES.map((p) => {
            const active = prizeChoice === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPrizeChoice(p.id)}
                className={`group overflow-hidden rounded-2xl border text-left transition ${
                  active
                    ? "border-[#E8C97A] bg-[#181C2B] shadow-xl shadow-[#C8A253]/15"
                    : "border-[#252836] bg-[#12141B] hover:border-[#C8A253]/60"
                }`}
              >
                <div className="aspect-[16/10] overflow-hidden bg-[#0A0B0F]">
                  <img
                    src={p.image}
                    alt={p.name}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#E8C97A]">{p.value}</span>
                    {active && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                  </div>
                  <div className="font-serif-display mt-1 text-base font-bold text-[#F4EFE6]">{p.name}</div>
                  <p className="mt-1 text-xs leading-relaxed text-[#A6A298]">{p.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Entry Form + Bonus Multiplier */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#252836] bg-[#12141B] p-6 lg:col-span-6">
          <div className="text-xs font-bold uppercase tracking-widest text-[#C8A253]">
            Step 2 · Multiply Your Odds (Up to 10x Tickets!)
          </div>
          <p className="mt-1 text-xs text-[#A6A298]">
            Complete any of these free actions and check them off to add bonus tickets to your entry:
          </p>

          <div className="mt-4 space-y-2.5">
            {BONUS_TASKS.map((t) => {
              const checked = bonusActions.includes(t.id);
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                    checked ? "border-emerald-500/50 bg-emerald-500/10" : "border-[#252836] bg-[#0D0F16]"
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-3 text-xs text-[#F4EFE6]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleBonus(t.id)}
                      className="h-4 w-4 accent-[#C8A253]"
                    />
                    <span>
                      <strong>+{t.points} Tickets:</strong> {t.label}
                    </span>
                  </label>
                  {t.external ? (
                    <a
                      href={t.href}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 rounded-lg bg-red-600/20 px-2.5 py-1 text-[11px] font-bold text-red-200 hover:bg-red-600/30"
                    >
                      {t.cta}
                    </a>
                  ) : (
                    <Link
                      href={t.href}
                      className="shrink-0 rounded-lg bg-[#1B1E2A] px-2.5 py-1 text-[11px] font-bold text-[#E8C97A] hover:bg-[#252A3C]"
                    >
                      {t.cta}
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#C8A253]/50 bg-[#12141B] p-6 shadow-2xl lg:col-span-6">
          {!submitted ? (
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="font-serif-display text-2xl font-bold text-[#E8C97A]">
                  Step 3 · Lock In Your Entry
                </div>
                <span className="rounded-full bg-[#C8A253]/20 px-3 py-1 text-xs font-bold text-[#E8C97A]">
                  {potentialTickets} {potentialTickets === 1 ? "Ticket" : "Tickets"}
                </span>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#BEB9AF]">Your YouTube @handle *</label>
                <input
                  type="text"
                  required
                  value={youtubeHandle}
                  onChange={(e) => setYoutubeHandle(e.target.value)}
                  placeholder="@YourYouTubeHandle"
                  className="w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] px-3.5 py-2.5 text-sm text-[#F4EFE6] placeholder:text-[#767268] focus:border-[#C8A253] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#BEB9AF]">Email Address (for Winner Notification &amp; Free Art Book) *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] px-3.5 py-2.5 text-sm text-[#F4EFE6] placeholder:text-[#767268] focus:border-[#C8A253] focus:outline-none"
                />
              </div>

              {error && <div className="text-xs text-rose-400">{error}</div>}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#C8A253] py-3.5 text-sm font-bold text-[#0B0C10] shadow-lg shadow-[#C8A253]/20 transition hover:bg-[#E8C97A] disabled:opacity-50"
              >
                {busy
                  ? "Recording Your Tickets..."
                  : `Enter Giveaway (${potentialTickets} Tickets) + Unlock Free Art Book →`}
              </button>

              <p className="text-center text-[11px] text-[#8F8B82]">
                100% free to enter · No purchase necessary · Open worldwide · Winners verified &amp; announced on @ChroniclesOfArdaTV.
              </p>
            </form>
          ) : (
            <div className="space-y-4 animate-fade-up">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Entry Confirmed in Cloudflare Vault!
              </div>
              <h3 className="font-serif-display text-2xl font-bold text-[#F4EFE6]">
                You&apos;re In With {submitted.entries} Giveaway Tickets!
              </h3>
              <p className="text-xs leading-relaxed text-[#CFCAC0]">
                As a thank-you for joining the Road to 1,000 Subscribers, download your guaranteed{" "}
                <strong>17-Page Collector&apos;s First Age Art Book PDF</strong> and{" "}
                <strong>10 HD Desktop Wallpapers</strong> right now:
              </p>
              <a
                href={submitted.pdfUrl}
                download
                className="block rounded-xl bg-[#C8A253] py-3 text-center text-xs font-bold text-[#0B0C10] hover:bg-[#E8C97A]"
              >
                Download 17-Page Collector&apos;s Art Book (PDF)
              </a>
              <a
                href={submitted.wallpapersUrl}
                download
                className="block rounded-xl border border-[#C8A253]/60 py-2.5 text-center text-xs font-semibold text-[#E8C97A] hover:bg-[#1B1E2A]"
              >
                Download 10 HD Wallpapers (.zip)
              </a>
              <div className="flex flex-wrap gap-2 pt-2">
                <a
                  href={SITE.youtubeSubscribe}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600/20 px-3 py-1.5 text-xs font-bold text-red-200 hover:bg-red-600/30"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Make Sure You&apos;re Subscribed!
                </a>
                <a
                  href={SITE.shopifyStore}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3042] px-3 py-1.5 text-xs font-semibold text-[#E8C97A] hover:border-[#C8A253]"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Browse shop.chroniclesofarda.com
                </a>
              </div>
            </div>
          )}
        </div>
      </section>

      <div id="share-giveaway">
        <ViralShareBar
          title="Chronicles of Arda 1,000-Subscriber Tolkien Merch & Starlight Necklace Giveaway!"
          text="Win an official First Age Heavyweight Hoodie or Starlight Crest Necklace (+ instant FREE 17-page Silmarillion Art Book for every entrant!):"
          path="/giveaway"
        />
      </div>
    </div>
  );
}
