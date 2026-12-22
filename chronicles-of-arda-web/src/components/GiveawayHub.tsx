"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SITE } from "@/lib/content";
import { ViralShareBar } from "@/components/ViralShareBar";
import { GoldProgress } from "@/components/GoldProgress";
import { SpotlightCard } from "@/components/SpotlightCard";
import { CheckCircle2, Sparkles, Trophy, Ticket, ShoppingBag, Flame, Users, Copy, Check, Clock, Award, Crown, BookOpen, ImageIcon, Film } from "lucide-react";

const GRAND_PRIZES = [
  {
    id: "collector_vault",
    name: "Deluxe Illustrated Tolkien Box Set + Full Arda Merch Chest",
    value: "$500+ Grand Prize · This Month's Vault",
    image: "/images/merch_hoodie.jpg",
    desc: "Illustrated Collector's Edition Silmarillion & Hobbit/LOTR Box Set paired with our Heavyweight Hoodie, Engraved Starlight Pendant & Two Trees Desk Mat.",
  },
  {
    id: "replica_blade",
    name: "Collector Display Sword / Weta Statue Choice + Hoodie Bundle",
    value: "Upcoming Monthly Rotation · $550–$850 Value",
    image: "/images/merch_pendant.jpg",
    desc: "Vote & lock your preferred grand prize style — wall-mounted Collector Display Replica or Weta Polystone Collectible shipped worldwide.",
  },
  {
    id: "runner_up_top3",
    name: "Guaranteed Top-3 Leaderboard Merch Prizes (No Luck Needed!)",
    value: "Guaranteed for #1, #2 & #3 on Leaderboard",
    image: "/images/merch_deskmat.jpg",
    desc: "Finish in the Top 3 ticket holders at month-end and win official Chronicles of Arda Hoodies, Pendants & Desk Mats guaranteed — even outside the Grand Draw!",
  },
];

const QUEST_TASKS = [
  { id: "subscribe", label: "Subscribe to @ChroniclesOfArdaTV on YouTube", points: 5, href: SITE.youtubeSubscribe, external: true, cta: "Subscribe →" },
  { id: "comment_yt", label: "Leave a lore comment on our latest YouTube video or Short", points: 4, href: SITE.youtubeChannel, external: true, cta: "Comment YT →" },
  { id: "comment_ig", label: "Follow & comment on Instagram (@chroniclesofardatv)", points: 3, href: "https://www.instagram.com/chroniclesofardatv/", external: true, cta: "Instagram →" },
  { id: "comment_fb", label: "Follow & comment on Facebook (@ChroniclesOfArdaTV)", points: 3, href: "https://www.facebook.com/ChroniclesOfArdaTV/", external: true, cta: "Facebook →" },
  { id: "comment_tiktok", label: "Follow & comment on TikTok (@chroniclesofardatv)", points: 3, href: "https://www.tiktok.com/@chroniclesofardatv", external: true, cta: "TikTok →" },
  { id: "comment_x", label: "Follow & reply on X / Twitter (@ChroniclesArda)", points: 3, href: "https://x.com/ChroniclesArda", external: true, cta: "X →" },
  { id: "comment_bsky", label: "Follow & comment on Bluesky (@chroniclesofardatv.bsky.social)", points: 3, href: "https://bsky.app/profile/chroniclesofardatv.bsky.social", external: true, cta: "Bluesky →" },
  { id: "comment_pin", label: "Follow & save a Pin on Pinterest (@chroniclesofardatv)", points: 3, href: "https://www.pinterest.com/chroniclesofardatv/", external: true, cta: "Pinterest →" },
  { id: "comment_reddit", label: "Join & comment inside r/ChroniclesOfArdaTV on Reddit", points: 3, href: "https://www.reddit.com/r/ChroniclesOfArdaTV/", external: true, cta: "Reddit →" },
  { id: "languages", label: "Complete 1 Elvish lesson in the 8-Language Academy", points: 2, href: "/languages", external: false, cta: "Elvish →" },
  { id: "games", label: "Play today's Arda-dle or Great House Quiz", points: 2, href: "/games", external: false, cta: "Play →" },
];

const MILESTONES = [
  { tickets: 10, title: "17-Page First Age Art Book PDF", icon: BookOpen },
  { tickets: 25, title: "4K Arda Wallpaper Vault + Elvish Seal", icon: ImageIcon },
  { tickets: 50, title: "Early Private Access to Next Episode", icon: Film },
  { tickets: 100, title: "Guaranteed Name in Episode End Credits", icon: Crown },
];

type LeaderboardRow = {
  rank: number;
  handle: string;
  tickets: number;
  referrals: number;
  streak: number;
  storeBoosted: boolean;
};

function DrawCountdown({ endsAt }: { endsAt: string }) {
  const [countdown, setCountdown] = useState<number[]>([]);

  useEffect(() => {
    const tick = () => {
      const diff = Math.max(0, new Date(endsAt).getTime() - Date.now());
      const days = Math.floor(diff / 86400000);
      const hrs = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setCountdown([days, hrs, mins, secs]);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endsAt]);

  return (
    <div className="draw-clock" role="timer" aria-label="Time until the monthly draw">
      <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.2em] text-[#dbb876]">
        <Clock size={13} /> Monthly draw in
      </div>
      <div className="grid grid-cols-4 gap-2">
        {["Days", "Hours", "Mins", "Secs"].map((unit, index) => (
          <div className="clock-tile" key={unit}>
            <strong className="font-serif-display" key={countdown[index]}>
              {countdown[index]?.toString().padStart(2, "0") ?? "––"}
            </strong>
            {unit}
          </div>
        ))}
      </div>
    </div>
  );
}

function Podium({ rows }: { rows: LeaderboardRow[] }) {
  return (
    <div className="podium" aria-label="Top three ticket holders">
      {[2, 1, 3].map((rank) => {
        const row = rows.find((entry) => entry.rank === rank);
        return (
          <div key={rank} data-rank={rank}>
            <span className="place font-serif-display">{rank === 1 && <Crown size={19} />} #{rank}</span>
            <strong title={row?.handle}>{row?.handle || "Open"}</strong>
            <span>{row ? `${row.tickets.toLocaleString()} tickets` : "—"}</span>
          </div>
        );
      })}
    </div>
  );
}

export function GiveawayHub() {
  const [prizeChoice, setPrizeChoice] = useState("collector_vault");
  const [email, setEmail] = useState("");
  const [youtubeHandle, setYoutubeHandle] = useState("");
  const [bonusActions, setBonusActions] = useState<string[]>(["subscribe", "comment_yt"]);
  const [shopifyTier, setShopifyTier] = useState<"none" | "tier1" | "tier2" | "tier3">("none");
  const [shopifyOrderRef, setShopifyOrderRef] = useState("");
  const [referredBy, setReferredBy] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkinMsg, setCheckinMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [submitted, setSubmitted] = useState<{
    entries: number;
    referralCode: string;
    referralUrl: string;
    checkinStreak: number;
    pdfUrl: string;
    wallpapersUrl: string;
  } | null>(null);
  const [stats, setStats] = useState<{
    entrants: number;
    tickets: number;
    storeOrders: number;
    totalReferrals: number;
    endsAt: string;
    leaderboard: LeaderboardRow[];
  } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const r = params.get("ref");
    if (r) setReferredBy(r.trim().toUpperCase());
    const em = params.get("email");
    if (em) setEmail(em);

    fetch("/api/giveaway")
      .then((res) => res.json())
      .then((d) => {
        if (d && d.ok) {
          setStats({
            entrants: d.entrants || 0,
            tickets: d.tickets || 0,
            storeOrders: d.storeOrders || 0,
            totalReferrals: d.totalReferrals || 0,
            endsAt: d.campaign?.ends_at || "2026-12-31T23:59:59Z",
            leaderboard: d.leaderboard || [],
          });
        }
      })
      .catch(() => null);
  }, []);

  const toggleBonus = (id: string) => {
    setBonusActions((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const shopBonus = shopifyOrderRef.trim().length >= 4
    ? shopifyTier === "tier3" ? 100 : shopifyTier === "tier2" ? 50 : shopifyTier === "tier1" ? 25 : 0
    : 0;
  const questTotal = QUEST_TASKS.filter((t) => bonusActions.includes(t.id)).reduce((s, t) => s + t.points, 0);
  const potentialTickets = 1 + 2 + questTotal + shopBonus;
  const activeTickets = submitted?.entries ?? potentialTickets;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let trafficSource = "direct";
      try {
        const stored = JSON.parse(window.localStorage.getItem("arda_traffic_attr_v1") || "{}");
        if (stored?.source) trafficSource = stored.source;
      } catch {}
      const res = await fetch("/api/giveaway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          youtubeHandle,
          prizeChoice,
          bonusActions,
          shopifyTier,
          shopifyOrderRef,
          referredBy,
          trafficSource,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit entry");
      setSubmitted({
        entries: data.entries,
        referralCode: data.referralCode,
        referralUrl: data.referralUrl,
        checkinStreak: data.checkinStreak || 1,
        pdfUrl: data.pdfUrl,
        wallpapersUrl: data.wallpapersUrl,
      });
      fetch("/api/giveaway")
        .then((r) => r.json())
        .then((d) => {
          if (d?.ok) {
            setStats({
              entrants: d.entrants || 0,
              tickets: d.tickets || 0,
              storeOrders: d.storeOrders || 0,
              totalReferrals: d.totalReferrals || 0,
              endsAt: d.campaign?.ends_at || "2026-12-31T23:59:59Z",
              leaderboard: d.leaderboard || [],
            });
          }
        })
        .catch(() => null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record entry");
    } finally {
      setBusy(false);
    }
  };

  const doDailyCheckin = async () => {
    if (!email.trim()) {
      setCheckinMsg("Enter your email below first to claim your +2 daily streak tickets!");
      return;
    }
    try {
      const r = await fetch("/api/giveaway/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const d = await r.json();
      if (!r.ok) {
        setCheckinMsg(d.error || "Enter once below first to activate daily streaks.");
      } else if (d.alreadyCheckedIn) {
        setCheckinMsg(`Streak active (${d.checkinStreak}d)! Come back tomorrow for +2 more tickets.`);
      } else {
        setCheckinMsg(`+2 Streak Tickets claimed! Total: ${d.entries} tickets (${d.checkinStreak}-day streak 🔥)`);
        if (submitted) setSubmitted({ ...submitted, entries: d.entries, checkinStreak: d.checkinStreak });
      }
    } catch {
      setCheckinMsg("Could not check in right now.");
    }
  };

  const copyRef = () => {
    if (!submitted?.referralUrl) return;
    navigator.clipboard.writeText(submitted.referralUrl);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  return (
    <div className="vault-hub space-y-10">
      {/* Live Countdown & Vault Telemetry Strip */}
      <div className="folio-frame vault-stats">
        <DrawCountdown endsAt={stats?.endsAt || "2026-12-31T23:59:59Z"} />
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#C8A15A]/45 bg-[#191510] text-[#E7CA88]">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <div className="font-serif-display text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C8A15A]">Grand prize pool</div>
            <div className="font-book text-xl font-semibold text-[#F1E9DA]">$500+ Monthly Vault</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#C8A15A]/45 bg-[#191510] text-[#E7CA88]">
            <Ticket className="h-5 w-5" />
          </div>
          <div>
            <div className="font-serif-display text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C8A15A]">Tickets In Draw</div>
            <div className="font-book text-xl font-semibold text-[#F1E9DA]">
              {stats ? `${stats.tickets.toLocaleString()} (${stats.entrants} fans)` : "Live Pool"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#C8A15A]/45 bg-[#191510] text-[#E7CA88]">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <div className="font-serif-display text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C8A15A]">Referrals</div>
            <div className="font-book text-xl font-semibold text-[#F1E9DA]">+10 Tickets / Friend</div>
          </div>
        </div>
      </div>

      {/* Prize Showcase */}
      <section id="prizes" className="scroll-mt-32">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
            Step 1 · Choose your prize preference
          </div>
          <Link href="/summit" className="text-xs font-semibold text-[#E7CA88] hover:underline">
            Earn 5–75 extra tickets at the Arda Lore Summit →
          </Link>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {GRAND_PRIZES.map((p) => {
            const active = prizeChoice === p.id;
            return (
              <SpotlightCard key={p.id} sheen className={`prize-card ${active ? "selected" : ""}`}>
                <button
                  type="button"
                  onClick={() => setPrizeChoice(p.id)}
                  aria-pressed={active}
                  className="group flex h-full w-full flex-col text-left"
                >
                  <span className="relative block aspect-[16/10] w-full overflow-hidden bg-[#0A0B0F]">
                    <img src={p.image} alt="" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                    <span className="prize-value">{p.value}</span>
                    <span className="prize-check">{active && <CheckCircle2 className="stamp" size={23} />}</span>
                  </span>
                  <span className="block p-5">
                    <span className="font-serif-display block text-lg font-semibold text-[#F1E9DA] group-hover:text-[#ffe1ab]">{p.name}</span>
                    <span className="mt-2 block text-xs leading-relaxed text-[#b7ad9c]">{p.desc}</span>
                  </span>
                </button>
              </SpotlightCard>
            );
          })}
        </div>
      </section>

      {/* Store Order Multiplier Banner */}
      <section className="rounded-sm border border-[#C8A15A]/55 bg-gradient-to-br from-[#1B160E] via-[#120F0A] to-[#0C0A08] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#E7CA88]">
              <ShoppingBag className="h-4 w-4" /> Step 2 · Optional store bonus
            </div>
            <h2 className="font-serif-display mt-1 text-2xl font-bold text-[#F1E9DA]">
              Add up to 100 tickets with a store order
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#CFC6B4]">
              Use <strong className="text-[#E7CA88]">ARDA15</strong> for 15% off in the official store.
              Select your order tier and enter your order number to claim the bonus.
            </p>
          </div>
          <a
            href={`${SITE.shopifyStore}/discount/ARDA15?utm_source=giveaway_multiplier&utm_medium=site&utm_campaign=monthly_vault`}
            target="_blank"
            rel="noreferrer"
            className="foil-button gold-button px-5 py-2.5 font-serif-display text-xs font-bold uppercase tracking-[0.14em] text-[#080706] transition hover:bg-[#E7CA88]"
          >
            Shop With 15% OFF (ARDA15) ↗
          </a>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          {[
            { id: "none", title: "Free Entry Only", sub: "No purchase required", badge: "+0 Store Bonus" },
            { id: "tier1", title: "Mug / Tee / Print", sub: "$15–$39 Store Order", badge: "+25 TICKETS" },
            { id: "tier2", title: "Hoodie / Pendant", sub: "$40–$79 Store Order", badge: "+50 TICKETS" },
            { id: "tier3", title: "Collector Bundle", sub: "$80+ Store Order", badge: "+100 TICKETS" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setShopifyTier(opt.id as "none" | "tier1" | "tier2" | "tier3")}
              aria-pressed={shopifyTier === opt.id}
              className={`tactile rounded-sm border p-3.5 text-left transition ${
                shopifyTier === opt.id
                  ? "border-[#E7CA88] bg-[#C8A15A]/15"
                  : "border-[#2C261D] bg-[#0B0907] hover:border-[#C8A15A]/50"
              }`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#E7CA88]">{opt.badge}</div>
              <div className="mt-1 text-sm font-semibold text-[#F1E9DA]">{opt.title}</div>
              <div className="text-[11px] text-[#9A9080]">{opt.sub}</div>
            </button>
          ))}
        </div>

        {shopifyTier !== "none" && (
          <div className="animate-fade-up mt-4 max-w-md">
            <label htmlFor="order-ref" className="block text-[11px] font-bold uppercase tracking-wider text-[#E7CA88]">
              Shopify Order Number (e.g. #1042 — verified at draw)
            </label>
            <input id="order-ref"
              type="text"
              value={shopifyOrderRef}
              onChange={(e) => setShopifyOrderRef(e.target.value)}
              placeholder="#1042 or COA-1042"
              className="mt-1.5 w-full rounded-sm border border-[#C8A15A]/55 bg-[#080706] px-3.5 py-2.5 text-sm text-[#F1E9DA] placeholder-[#6E6659] focus:border-[#E7CA88] focus:outline-none"
            />
          </div>
        )}
      </section>

      {/* Multi-Platform Action Quests + Entry Card */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-sm border border-[#2C261D] bg-[#110F0C] p-4 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
              Step 3 · Complete quests
            </div>
            <button
              type="button"
              onClick={doDailyCheckin}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#C8A15A]/60 bg-[#1B1711] px-3 py-1 text-[11px] font-bold text-[#E7CA88] hover:bg-[#C8A15A] hover:text-[#080706]"
            >
              <Flame className="h-3.5 w-3.5" /> Daily Check-In (+2/day)
            </button>
          </div>
          {checkinMsg && <div className="mt-2 rounded-sm border border-[#C8A15A]/40 bg-[#C8A15A]/10 px-3 py-2 text-xs text-[#E7CA88]">{checkinMsg}</div>}
          <p className="mt-1 text-xs text-[#9A9080]">
            Check off each quest you complete to update your estimated tickets.
          </p>

          <div className="mt-4 space-y-2">
            {QUEST_TASKS.map((t) => {
              const checked = bonusActions.includes(t.id);
              return (
                <div
                  key={t.id}
                  className={`quest flex items-center justify-between gap-3 rounded-sm border p-3 transition ${
                    checked ? "border-[#C8A15A]/65 bg-[#C8A15A]/10" : "border-[#2C261D] bg-[#0C0A08]"
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-3 text-xs text-[#F1E9DA]">
                    <span
                      className={`quest-toggle flex h-5 w-5 shrink-0 items-center justify-center border transition ${
                        checked ? "border-[#E7CA88] bg-[#C8A15A] text-[#080706]" : "border-[#5A4C36] bg-[#15120E]"
                      }`}
                    >
                      <input type="checkbox" checked={checked} onChange={() => toggleBonus(t.id)} className="sr-only" />
                      {checked && <Check className="stamp" size={15} strokeWidth={3} />}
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
                      className="shrink-0 rounded border border-[#C8A15A]/55 bg-[#1B1711] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#E7CA88] hover:bg-[#C8A15A] hover:text-[#080706]"
                    >
                      {t.cta}
                    </a>
                  ) : (
                    <Link
                      href={t.href}
                      className="shrink-0 rounded border border-[#352E22] bg-[#181511] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#D8CEBC] hover:border-[#C8A15A] hover:text-[#E7CA88]"
                    >
                      {t.cta}
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Registration + Viral Referral Engine */}
        <div className="rounded-sm border border-[#C8A15A]/45 bg-[#14110D] p-4 sm:p-6 lg:col-span-5">
          <div className="text-xs font-bold uppercase tracking-widest text-[#E7CA88]">
            Step 4 · Enter the monthly draw
          </div>

          <div className="mt-3 flex items-center justify-between rounded-sm border border-[#C8A15A]/35 bg-[#0C0A08] p-4">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#9A9080]">{submitted ? "Confirmed tickets" : "Your estimated tickets"}</div>
              <div aria-live="polite" className="font-serif-display text-3xl font-bold text-[#E7CA88]"><span className="stamp inline-block" key={activeTickets}>{activeTickets}</span> Tickets</div>
            </div>
            <Sparkles className="h-7 w-7 text-[#E7CA88]" />
          </div>

          {submitted ? (
            <div className="mt-5 space-y-4">
              <div className="vault-ticket" role="status">
                <Ticket className="stamp mx-auto mb-2" size={32} strokeWidth={1.4} />
                <div className="text-[10px] uppercase tracking-[.3em]">Vault ticket confirmed</div>
                <div className="font-serif-display mt-2 text-xl">
                  {submitted.entries} tickets in this month&apos;s draw
                </div>
                {submitted.referralUrl && (
                  <p className="mt-3 border-t border-dashed border-[#e7ca88]/40 pt-3 text-xs">
                    {submitted.checkinStreak}-day streak · Earn 10 tickets for each friend who enters with your link.
                  </p>
                )}
              </div>

              {submitted.referralUrl && (
                <div className="rounded-sm border border-[#C8A15A]/45 bg-[#0B0907] p-4">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-[#E7CA88]">
                    Your Personal +10 Ticket Referral Link (Code: {submitted.referralCode})
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      readOnly
                      value={submitted.referralUrl}
                      className="w-full rounded-sm border border-[#2C261D] bg-[#14110D] px-3 py-2 font-mono text-xs text-[#E7CA88]"
                    />
                    <button
                      type="button"
                      onClick={copyRef}
                      className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-[#C8A15A] px-3 py-2 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
                    >
                      {copiedRef ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      {copiedRef ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid gap-2 sm:grid-cols-2">
                <a
                  href={submitted.pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-sm bg-[#C8A15A] px-4 py-2.5 text-center text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
                >
                  📖 Download Free Art Book PDF
                </a>
                <a
                  href={submitted.wallpapersUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-sm border border-[#C8A15A]/55 px-4 py-2.5 text-center text-xs font-bold text-[#E7CA88] hover:bg-[#C8A15A]/15"
                >
                  🖼️ Download 4K Wallpapers
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="mt-4 space-y-3.5">
              {referredBy && (
                <div className="rounded-sm border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-200">
                  ✨ Invited by referral code <strong>{referredBy}</strong> — your entry credits them +10 bonus tickets!
                </div>
              )}
              <div>
                <label htmlFor="entry-email" className="block text-[11px] font-bold uppercase tracking-wider text-[#9A9080]">Email Address (Winner Notification)</label>
                <input id="entry-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-sm border border-[#2C261D] bg-[#0B0907] px-3.5 py-2.5 text-sm text-[#F1E9DA] focus:border-[#E7CA88] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="entry-handle" className="block text-[11px] font-bold uppercase tracking-wider text-[#9A9080]">YouTube or Social @Handle (Optional)</label>
                <input id="entry-handle"
                  type="text"
                  value={youtubeHandle}
                  onChange={(e) => setYoutubeHandle(e.target.value)}
                  placeholder="@YourHandle (optional — for leaderboard)"
                  className="mt-1 w-full rounded-sm border border-[#2C261D] bg-[#0B0907] px-3.5 py-2.5 text-sm text-[#F1E9DA] focus:border-[#E7CA88] focus:outline-none"
                />
              </div>
              {error && <div className="rounded-sm border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200">{error}</div>}
              <button
                type="submit"
                disabled={busy}
                className="foil-button gold-button w-full px-5 py-3 font-serif-display text-sm font-bold uppercase tracking-[0.14em] text-[#080706] transition hover:brightness-110 disabled:opacity-60"
              >
                {busy ? "Locking Tickets..." : `Lock In ${potentialTickets} Tickets & Unlock Art Book`}
              </button>
              <p className="text-[11px] leading-relaxed text-[#aba08d]">
                Official Rules &amp; Free AMOE: No purchase is necessary to enter or win; a purchase increases ticket count
                via the Store Multiplier while free quests, daily streaks &amp; referrals are open worldwide (18+ or with
                parental consent). Free mail-in AMOE available via hello@chroniclesofarda.com.
              </p>
            </form>
          )}
        </div>
      </section>

      {/* ContestBurner Milestone Ladder + Live Leaderboard */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-sm border border-[#2C261D] bg-[#110F0C] p-4 sm:p-6 lg:col-span-5">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
            <Award className="h-4 w-4" /> Ticket milestones
          </div>
          <p className="mt-3 flex items-center justify-between text-xs text-[#d5c4a9]">
            <span>{submitted ? "Confirmed" : "Estimated"} rewards</span>
            <strong>{activeTickets} / 100 tickets</strong>
          </p>
          <GoldProgress label="Ticket milestones" value={activeTickets} />
          <div className="mt-4 space-y-2.5">
            {MILESTONES.map((m) => {
              const unlocked = activeTickets >= m.tickets;
              return (
                <div
                  key={m.tickets}
                  className={`milestone flex items-center justify-between gap-2 rounded-sm border p-3.5 ${
                    unlocked ? "border-[#d4a762]/50 bg-[#221b10]" : "border-[#2C261D] bg-[#0B0907]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <m.icon className="shrink-0 text-[#d6b578]" size={19} />
                    <div>
                      <div className="text-xs font-bold text-[#F1E9DA]">{m.title}</div>
                      <div className="text-[11px] text-[#9A9080]">Unlocks at {m.tickets} tickets</div>
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${unlocked ? "unlocked stamp" : "bg-[#1C1812] text-[#9A9080]"}`}>
                    {unlocked ? "Unlocked ✓" : `${Math.max(0, m.tickets - activeTickets)} left`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div id="leaderboard" className="min-w-0 scroll-mt-32 rounded-sm border border-[#2C261D] bg-[#110F0C] p-4 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#E7CA88]">
              <Trophy className="h-4 w-4" /> Live monthly leaderboard
            </div>
          </div>
          <Podium rows={stats?.leaderboard ?? []} />
          <div className="mt-4 overflow-x-auto">
            {stats && stats.leaderboard.length > 0 ? (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#2C261D] text-[10px] uppercase tracking-wider text-[#9A9080]">
                    <th className="pb-2">Rank</th>
                    <th className="pb-2">Fellow</th>
                    <th className="pb-2">Tickets</th>
                    <th className="pb-2">Referrals</th>
                    <th className="pb-2">Badges</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.leaderboard.map((row) => (
                    <tr key={row.rank} className="border-b border-[#1E1A14]">
                      <td className="py-2.5 font-bold text-[#E7CA88]">
                        #{row.rank}
                      </td>
                      <td className="py-2.5 font-mono text-[#F1E9DA]">{row.handle}</td>
                      <td className="py-2.5 font-bold text-emerald-400">{row.tickets.toLocaleString()}</td>
                      <td className="py-2.5 text-[#CFC6B4]">{row.referrals}</td>
                      <td className="py-2.5">
                        {row.storeBoosted && (
                          <span className="mr-1 rounded bg-[#C8A15A]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#E7CA88]">STORE VIP</span>
                        )}
                        {row.streak > 0 && (
                          <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-[10px] font-bold text-orange-300">🔥 {row.streak}d</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="rounded-sm border border-dashed border-[#2C261D] p-8 text-center text-xs text-[#9A9080]">
                Rankings will appear here when available.
              </div>
            )}
          </div>
        </div>
      </section>

      <div id="share-giveaway">
        <ViralShareBar
          title="Share & Earn +10 Unlimited Referral Tickets Per Friend"
          text="I just entered the $500+ Chronicles of Arda Monthly Tolkien Collector's Giveaway — enter free & unlock the 17-page First Age Art Book!"
          path={submitted?.referralUrl || "/giveaway"}
        />
      </div>
    </div>
  );
}
