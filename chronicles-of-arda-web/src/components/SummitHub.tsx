"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, Mic, Calendar, Users, CheckCircle2, Ticket, Crown, Share2 } from "lucide-react";

const DAYS = [
  {
    day: "Day 1",
    title: "The First Age & The Secret Fire",
    sessions: [
      "The Music of the Ainur & Creation of Arda",
      "Melkor vs Sauron: Anatomy of Evil in the Legendarium",
      "Fëanor, the Silmarils & the Doom of the Noldor",
      "Beren & Lúthien: Tolkien's Greatest Love Story",
      "The Fall of Gondolin & War of Wrath Deep Dive",
    ],
  },
  {
    day: "Day 2",
    title: "Languages, Cartography & Illustrated Cinema",
    sessions: [
      "Speaking Real Quenya & Sindarin (Interactive Workshop)",
      "Hand-Drawn Cartography: From Beleriand to the Third Age",
      "Bringing Tolkien to Life with Modern Illustrated Cinema",
      "Composing Fantasy Soundscapes & Elvish Motifs",
      "Creator Panel: Growing a Tolkien Lore Channel or Podcast",
    ],
  },
  {
    day: "Day 3",
    title: "Second & Third Age + Live Grand Finale",
    sessions: [
      "The Downfall of Númenor & the Akallabêth",
      "Hidden Revelations inside Tolkien's 2023 Letters",
      "Tabletop & RPG Worldbuilding in Middle-earth",
      "Live Q&A Fellowship Roundtable with Featured Creators",
      "LIVE Monthly $1,500 Summit Edition Collector Giveaway Draw!",
    ],
  },
];

export function SummitHub() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [passTier, setPassTier] = useState<"free" | "all_access" | "vip">("free");
  const [referredBy, setReferredBy] = useState("");
  const [regBusy, setRegBusy] = useState(false);
  const [regDone, setRegDone] = useState<{ message: string; bonusGiveawayUrl: string } | null>(null);
  const [regErr, setRegErr] = useState<string | null>(null);

  // Speaker application state
  const [spName, setSpName] = useState("");
  const [spEmail, setSpEmail] = useState("");
  const [spUrl, setSpUrl] = useState("");
  const [spAudience, setSpAudience] = useState("10K–50K");
  const [spTopic, setSpTopic] = useState("");
  const [spBusy, setSpBusy] = useState(false);
  const [spDone, setSpDone] = useState<{ message: string; partnerRefLink: string } | null>(null);
  const [spErr, setSpErr] = useState<string | null>(null);

  const [stats, setStats] = useState<{ attendees: number; speakerApplications: number } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref") || params.get("speaker") || "";
    if (ref) setReferredBy(ref.trim());
    fetch("/api/summit")
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) setStats({ attendees: d.attendees || 0, speakerApplications: d.speakerApplications || 0 });
      })
      .catch(() => null);
  }, []);

  const submitAttendee = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegErr(null);
    setRegBusy(true);
    try {
      let trafficSource = "direct";
      try {
        const stored = JSON.parse(window.localStorage.getItem("arda_traffic_attr_v1") || "{}");
        if (stored?.source) trafficSource = stored.source;
      } catch {}
      const r = await fetch("/api/summit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "attendee", name, email, passTier, referredBy, trafficSource }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not register");
      setRegDone({ message: d.message, bonusGiveawayUrl: d.bonusGiveawayUrl });
    } catch (err) {
      setRegErr(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setRegBusy(false);
    }
  };

  const submitSpeaker = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpErr(null);
    setSpBusy(true);
    try {
      const r = await fetch("/api/summit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "speaker",
          name: spName,
          email: spEmail,
          channelUrl: spUrl,
          audienceSize: spAudience,
          topicPitch: spTopic,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not submit speaker pitch");
      setSpDone({ message: d.message, partnerRefLink: d.partnerRefLink });
    } catch (err) {
      setSpErr(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSpBusy(false);
    }
  };

  return (
    <div className="space-y-12">
      {/* KPI Banner */}
      <div className="folio-frame grid gap-4 p-6 sm:grid-cols-3">
        <div className="flex items-center gap-3">
          <Calendar className="h-6 w-6 text-[#E7CA88]" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#C8A15A]">3-Day Virtual Festival</div>
            <div className="font-serif-display text-lg font-bold text-[#F1E9DA]">18+ Tolkien Creators &amp; Scholars</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Users className="h-6 w-6 text-[#E7CA88]" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#C8A15A]">Global Fellowship</div>
            <div className="font-serif-display text-lg font-bold text-[#F1E9DA]">
              Free 48h Access {stats && stats.attendees > 0 ? `(${stats.attendees} reserved)` : "Worldwide"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Share2 className="h-6 w-6 text-[#E7CA88]" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#C8A15A]">Creator Partner Program</div>
            <div className="font-serif-display text-lg font-bold text-[#F1E9DA]">50% Affiliate Pass Commission</div>
          </div>
        </div>
      </div>

      {/* 3-Tier Ticket Cards */}
      <section>
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
          Choose Your Summit Pass Tier
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            {
              id: "free",
              badge: "MOST POPULAR · FREE",
              title: "Free Festival Pass",
              price: "$0",
              perks: [
                "48-hour free access to all 18+ creator sessions",
                "Live community watch party & Q&A chat",
                "+5 Bonus Tickets into Monthly Collector Giveaway",
                "Instant 17-Page First Age Art Book PDF",
              ],
            },
            {
              id: "all_access",
              badge: "FAST-ACTION UPGRADE",
              title: "All-Access Lifetime Pass",
              price: "$49 Early Bird",
              perks: [
                "Lifetime HD on-demand replays of every session",
                "Private audio podcast feed + full transcripts",
                "Exclusive speaker bonus kits, maps & Elvish guides",
                "+25 Bonus Tickets into Monthly Collector Giveaway",
              ],
            },
            {
              id: "vip",
              badge: "LIMITED COLLECTOR EDITION",
              title: "VIP Fellowship Box Pass",
              price: "$199",
              perks: [
                "Everything in All-Access Lifetime Pass",
                "Official Arda Hoodie + Starlight Pendant shipped free",
                "Live private VIP Roundtable with speakers",
                "+75 Bonus Tickets + Name in Summit & Episode Credits",
              ],
            },
          ].map((t) => {
            const active = passTier === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setPassTier(t.id as "free" | "all_access" | "vip")}
                className={`flex flex-col justify-between rounded-2xl border p-6 text-left transition ${
                  active
                    ? "border-[#E7CA88] bg-[#1A1610] shadow-[0_18px_40px_rgba(200,161,90,0.16)]"
                    : "border-[#2C261D] bg-[#110F0C] hover:border-[#C8A15A]/60"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#E7CA88]">{t.badge}</span>
                    {active && <CheckCircle2 className="h-4 w-4 text-[#E7CA88]" />}
                  </div>
                  <div className="font-serif-display mt-2 text-xl font-bold text-[#F1E9DA]">{t.title}</div>
                  <div className="mt-1 text-2xl font-bold text-[#E7CA88]">{t.price}</div>
                  <ul className="mt-4 space-y-2 text-xs text-[#CFC6B4]">
                    {t.perks.map((pk) => (
                      <li key={pk} className="flex items-start gap-2">
                        <span className="text-[#E7CA88]">✦</span>
                        <span>{pk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Attendee Registration Form */}
      <section className="rounded-2xl border border-[#C8A15A]/50 bg-[#14110D] p-7">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#E7CA88]">
              <Ticket className="h-4 w-4" /> Reserve Your Seat Now
            </div>
            <h2 className="font-serif-display mt-2 text-2xl font-bold text-[#F1E9DA]">
              Claim Your Free Pass &amp; Early-Bird Upgrade Window
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#CFC6B4]">
              Reserve your free seat today to receive the speaker lineup reveal, private session calendar, and instant
              bonus entries into this month&apos;s <strong>\$500+ Collector&apos;s Vault Giveaway</strong>.
            </p>
            {referredBy && (
              <div className="mt-3 rounded-lg border border-emerald-500/35 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
                🎙️ Referred by Summit Creator Partner: <strong>{referredBy}</strong>
              </div>
            )}
          </div>
          <div className="lg:col-span-6">
            {regDone ? (
              <div className="space-y-4 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-5 text-xs text-emerald-100">
                <div className="font-serif-display text-lg font-bold text-emerald-300">✦ Summit Pass Reserved!</div>
                <p>{regDone.message}</p>
                <Link
                  href={regDone.bonusGiveawayUrl}
                  className="inline-block rounded-lg bg-[#C8A15A] px-5 py-2.5 font-serif-display text-xs font-bold uppercase tracking-wider text-[#080706] hover:bg-[#E7CA88]"
                >
                  Claim Bonus Monthly Giveaway Tickets →
                </Link>
              </div>
            ) : (
              <form onSubmit={submitAttendee} className="space-y-3">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Name or @Handle"
                  className="w-full rounded-lg border border-[#2C261D] bg-[#0B0907] px-3.5 py-2.5 text-sm text-[#F1E9DA] focus:border-[#E7CA88] focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address for your Summit Pass"
                  className="w-full rounded-lg border border-[#2C261D] bg-[#0B0907] px-3.5 py-2.5 text-sm text-[#F1E9DA] focus:border-[#E7CA88] focus:outline-none"
                />
                {regErr && <div className="text-xs text-red-300">{regErr}</div>}
                <button
                  type="submit"
                  disabled={regBusy}
                  className="w-full rounded-lg bg-gradient-to-r from-[#C8A15A] to-[#E7CA88] px-5 py-3 font-serif-display text-xs font-bold uppercase tracking-[0.14em] text-[#080706] hover:brightness-110"
                >
                  {regBusy ? "Reserving Pass..." : `Reserve ${passTier === "free" ? "Free Festival" : passTier === "all_access" ? "All-Access ($49 Waitlist)" : "VIP Collector ($199 Waitlist)"} Pass`}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* 3-Day Schedule */}
      <section>
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">3-Day Festival Architecture</div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {DAYS.map((d) => (
            <div key={d.day} className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#E7CA88]">{d.day}</div>
              <h3 className="font-serif-display mt-1 text-lg font-bold text-[#F1E9DA]">{d.title}</h3>
              <ul className="mt-4 space-y-2.5 text-xs text-[#CFC6B4]">
                {d.sessions.map((s) => (
                  <li key={s} className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8A15A]" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Creator / Speaker Partner Application */}
      <section id="apply-speaker" className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-7">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#E7CA88]">
              <Mic className="h-4 w-4" /> Call for Tolkien &amp; Fantasy Creators
            </div>
            <h2 className="font-serif-display mt-2 text-2xl font-bold text-[#F1E9DA]">
              Speak at The Arda Lore Summit &amp; Earn 50% Affiliate Revenue
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#CFC6B4]">
              Are you a Tolkien YouTuber, podcaster, illustrator, Elvish linguist, author, or tabletop GM? Join a
              relaxed 25-minute pre-recorded conversation — zero slide prep required!
            </p>
            <ul className="mt-4 space-y-2 text-xs text-[#D8CEBC]">
              <li className="flex items-center gap-2"><Crown className="h-4 w-4 text-[#E7CA88]" /> <strong>50% affiliate commission</strong> on every All-Access &amp; VIP Pass via your personal link</li>
              <li className="flex items-center gap-2"><Crown className="h-4 w-4 text-[#E7CA88]" /> <strong>3 professionally edited vertical Shorts</strong> cut from your interview for your own channels</li>
              <li className="flex items-center gap-2"><Crown className="h-4 w-4 text-[#E7CA88]" /> Cross-exposure to 15–20+ fantasy creators&apos; audiences simultaneously</li>
            </ul>
          </div>
          <div className="lg:col-span-6">
            {spDone ? (
              <div className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-5 text-xs text-emerald-100">
                <div className="font-serif-display text-base font-bold text-emerald-300">🎙️ Speaker Application Received!</div>
                <p>{spDone.message}</p>
                <div className="rounded-lg bg-[#080706] p-3 font-mono text-[11px] text-[#E7CA88]">{spDone.partnerRefLink}</div>
              </div>
            ) : (
              <form onSubmit={submitSpeaker} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <input required value={spName} onChange={(e) => setSpName(e.target.value)} placeholder="Creator / Channel Name" className="rounded-lg border border-[#2C261D] bg-[#0B0907] px-3.5 py-2.5 text-xs text-[#F1E9DA]" />
                  <input type="email" required value={spEmail} onChange={(e) => setSpEmail(e.target.value)} placeholder="Contact Email" className="rounded-lg border border-[#2C261D] bg-[#0B0907] px-3.5 py-2.5 text-xs text-[#F1E9DA]" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input required value={spUrl} onChange={(e) => setSpUrl(e.target.value)} placeholder="YouTube / Podcast / Social URL" className="rounded-lg border border-[#2C261D] bg-[#0B0907] px-3.5 py-2.5 text-xs text-[#F1E9DA]" />
                  <select value={spAudience} onChange={(e) => setSpAudience(e.target.value)} className="rounded-lg border border-[#2C261D] bg-[#0B0907] px-3.5 py-2.5 text-xs text-[#F1E9DA]">
                    <option value="1K–10K">Audience: 1K – 10K</option>
                    <option value="10K–50K">Audience: 10K – 50K</option>
                    <option value="50K–250K">Audience: 50K – 250K</option>
                    <option value="250K+">Audience: 250K+</option>
                  </select>
                </div>
                <textarea required rows={3} value={spTopic} onChange={(e) => setSpTopic(e.target.value)} placeholder="Proposed 25-minute talk topic (e.g., Fëanor's Oath, Elvish Phonology, Tolkien Cartography...)" className="w-full rounded-lg border border-[#2C261D] bg-[#0B0907] px-3.5 py-2.5 text-xs text-[#F1E9DA]" />
                {spErr && <div className="text-xs text-red-300">{spErr}</div>}
                <button type="submit" disabled={spBusy} className="w-full rounded-lg border border-[#C8A15A] bg-[#C8A15A]/15 px-5 py-2.5 font-serif-display text-xs font-bold uppercase tracking-wider text-[#E7CA88] hover:bg-[#C8A15A] hover:text-[#080706]">
                  {spBusy ? "Submitting..." : "Apply as Guest Speaker / Partner Creator →"}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
