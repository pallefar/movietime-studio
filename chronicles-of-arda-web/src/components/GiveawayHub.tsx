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
      <div className="folio-frame grid gap-4 p-6 sm:grid-cols-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#C8A15A]/45 bg-[#191510] text-[#E7CA88]">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <div className="font-serif-display text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C8A15A]">Milestone Draw</div>
            <div className="font-serif-display text-lg font-semibold text-[#F1E9DA]">At 1,000 YouTube Subs</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#C8A15A]/45 bg-[#191510] text-[#E7CA88]">
            <Gift className="h-5 w-5" />
          </div>
          <div>
            <div className="font-serif-display text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C8A15A]">Guaranteed Gift</div>
            <div className="font-serif-display text-lg font-semibold text-[#F1E9DA]">17-Page Art Book Free</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#C8A15A]/45 bg-[#191510] text-[#E7CA88]">
            <Ticket className="h-5 w-5" />
          </div>
          <div>
            <div className="font-serif-display text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C8A15A]">Max Tickets / Fan</div>
            <div className="font-serif-display text-lg font-semibold text-[#F1E9DA]">
              Up to 10 Entries {stats && stats.entrants > 0 ? `(${stats.entrants} joined)` : ""}
            </div>
          </div>
        </div>
      </div>

      {/* Prize Picker */}
      <section>
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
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
                className={`group overflow-hidden border text-left transition ${
                  active
                    ? "border-[#E7CA88] bg-[#1A1610] shadow-[0_18px_40px_rgba(200,161,90,0.14)]"
                    : "border-[#2C261D] bg-[#110F0C] hover:border-[#C8A15A]/60"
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
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#E7CA88]">{p.value}</span>
                    {active && <CheckCircle2 className="h-4 w-4 text-[#E7CA88]" />}
                  </div>
                  <div className="font-serif-display mt-1 text-base font-bold text-[#F1E9DA]">{p.name}</div>
                  <p className="mt-1 text-xs leading-relaxed text-[#9A9080]">{p.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Entry Form + Bonus Multiplier */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6 lg:col-span-6">
          <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
            Step 2 · Multiply Your Odds (Up to 10x Tickets!)
          </div>
          <p className="mt-1 text-xs text-[#9A9080]">
            Complete any of these free actions and check them off to add bonus tickets to your entry:
          </p>

          <div className="mt-4 space-y-2.5">
            {BONUS_TASKS.map((t) => {
              const checked = bonusActions.includes(t.id);
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-3 border p-3.5 transition ${
                    checked ? "border-[#C8A15A]/65 bg-[#C8A15A]/10" : "border-[#2C261D] bg-[#0C0A08]"
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-3 text-xs text-[#F1E9DA]">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center border transition ${
                        checked
                          ? "border-[#E7CA88] bg-[#C8A15A] text-[#080706]"
                          : "border-[#5A4C36] bg-[#15120E]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBonus(t.id)}
                        className="sr-only"
                      />
                      {checked && <span className="text-[10px] font-bold leading-none">✓</span>}
                    </span>
                    <span>
                      <strong className="text-[#E7CA88]">+{t.points} Tickets:</strong> {t.label}
                    </span>
                  </label>
                  {t.external ? (
                    <a
                      href={t.href}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 border border-[#C8A15A]/55 bg-[#1B1711] px-2.5 py-1 font-serif-display text-[10px] uppercase tracking-[0.12em] text-[#E7CA88] hover:bg-[#C8A15A] hover:text-[#080706]"
                    >
                      {t.cta}
                    </a>
                  ) : (
                    <Link
                      href={t.href}
                      className="shrink-0 border border-[#352E22] bg-[#181511] px-2.5 py-1 font-serif-display text-[10px] uppercase tracking-[0.12em] text-[#D8CEBC] hover:border-[#C8A15A] hover:text-[#E7CA88]"
                    >
                      {t.cta}
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#C8A15A]/50 bg-[#110F0C] p-6 shadow-2xl lg:col-span-6">
          {!submitted ? (
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="font-serif-display text-2xl font-bold text-[#E7CA88]">
                  Step 3 · Lock In Your Entry
                </div>
                <span className="rounded-full bg-[#C8A15A]/20 px-3 py-1 text-xs font-bold text-[#E7CA88]">
                  {potentialTickets} {potentialTickets === 1 ? "Ticket" : "Tickets"}
                </span>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#B6AC9A]">Your YouTube @handle *</label>
                <input
                  type="text"
                  required
                  value={youtubeHandle}
                  onChange={(e) => setYoutubeHandle(e.target.value)}
                  placeholder="@YourYouTubeHandle"
                  className="w-full rounded-xl border border-[#352E22] bg-[#080706] px-3.5 py-2.5 text-sm text-[#F1E9DA] placeholder:text-[#767268] focus:border-[#C8A15A] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#B6AC9A]">Email Address (for Winner Notification &amp; Free Art Book) *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[#352E22] bg-[#080706] px-3.5 py-2.5 text-sm text-[#F1E9DA] placeholder:text-[#767268] focus:border-[#C8A15A] focus:outline-none"
                />
              </div>

              {error && <div className="text-xs text-rose-400">{error}</div>}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#C8A15A] py-3.5 text-sm font-bold text-[#080706] shadow-lg shadow-[#C8A15A]/20 transition hover:bg-[#E7CA88] disabled:opacity-50"
              >
                {busy
                  ? "Recording Your Tickets..."
                  : `Enter Giveaway (${potentialTickets} Tickets) + Unlock Free Art Book →`}
              </button>

              <p className="text-center text-[11px] text-[#8A8070]">
                100% free to enter · No purchase necessary · Open worldwide · Winners verified &amp; announced on @ChroniclesOfArdaTV.
              </p>
            </form>
          ) : (
            <div className="space-y-4 animate-fade-up">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Entry Confirmed in Cloudflare Vault!
              </div>
              <h3 className="font-serif-display text-2xl font-bold text-[#F1E9DA]">
                You&apos;re In With {submitted.entries} Giveaway Tickets!
              </h3>
              <p className="text-xs leading-relaxed text-[#D0C6B4]">
                As a thank-you for joining the Road to 1,000 Subscribers, download your guaranteed{" "}
                <strong>17-Page Collector&apos;s First Age Art Book PDF</strong> and{" "}
                <strong>10 HD Desktop Wallpapers</strong> right now:
              </p>
              <a
                href={submitted.pdfUrl}
                download
                className="block rounded-xl bg-[#C8A15A] py-3 text-center text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
              >
                Download 17-Page Collector&apos;s Art Book (PDF)
              </a>
              <a
                href={submitted.wallpapersUrl}
                download
                className="block rounded-xl border border-[#C8A15A]/60 py-2.5 text-center text-xs font-semibold text-[#E7CA88] hover:bg-[#1B1711]"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#352E22] px-3 py-1.5 text-xs font-semibold text-[#E7CA88] hover:border-[#C8A15A]"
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
