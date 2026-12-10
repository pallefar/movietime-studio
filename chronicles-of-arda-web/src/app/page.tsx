import Link from "next/link";
import {
  EPISODES,
  FEATURED_SPECIALS,
  LORE_ARTICLES,
  MERCH_ITEMS,
  SITE,
  SLEEP_MARATHON,
} from "@/lib/content";
import { StarfieldCanvas } from "@/components/StarfieldCanvas";
import { InteractiveArdaMap } from "@/components/InteractiveArdaMap";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";
import { ViralShareBar } from "@/components/ViralShareBar";
import { BookOpen, Compass, Gamepad2, Mail, Play, ShoppingBag, Sparkles } from "lucide-react";

const PORTALS = [
  {
    href: "/universe",
    icon: Compass,
    tag: "MOTION GRAPHICS",
    title: "Interactive Universe & Atlas",
    desc: "Scrub all Six Ages from Before Time to Mount Doom, trace Royal Bloodlines, and play the Music of the Ainur synth.",
    cta: "Enter Interactive Atlas →",
  },
  {
    href: "/canon",
    icon: BookOpen,
    tag: "26 VOLUMES · 1937–2023",
    title: "All Tolkien Books & Reading Order",
    desc: "Every Middle-earth book including all 12 History of Middle-earth volumes, interactive reading tracks & personal checklist.",
    cta: "Build Reading Order →",
  },
  {
    href: "/letters",
    icon: Mail,
    tag: "1981 + 2023 EXPANDED",
    title: "Tolkien's Letters Explorer",
    desc: "Searchable insights from Letter #131, #156 (Gandalf), #183 (Morgoth vs Sauron), #211 (Balrogs) & #246.",
    cta: "Explore the Letters →",
  },
  {
    href: "/games",
    icon: Gamepad2,
    tag: "VIRAL MINI-GAMES",
    title: "Daily Arda-dle & House Quiz",
    desc: "Guess today's secret Tolkien figure, find your Great House + relic, and earn your Loremaster of Valinor rank.",
    cta: "Play Free Now →",
  },
];

export default function HomePage() {
  return (
    <div>
      {/* 0. LIVE 1K GIVEAWAY ANNOUNCEMENT RIBBON */}
      <div className="border-b border-[#C8A253]/30 bg-gradient-to-r from-[#1A1610] via-[#221C10] to-[#1A1610] px-4 py-2 text-center text-xs text-[#F4EFE6]">
        <span className="font-bold text-[#E8C97A]">🎁 1,000-SUBSCRIBER GIVEAWAY LIVE:</span>{" "}
        Win an Official First Age Hoodie or Starlight Crest Necklace + Instant FREE 17-Page Art Book!{" "}
        <Link href="/giveaway" className="ml-1 font-bold text-[#E8C97A] underline hover:text-[#FFF2C9]">
          Enter Free Now →
        </Link>
      </div>

      {/* 1. CINEMATIC LIVE STARFIELD HERO */}
      <section className="relative overflow-hidden border-b border-[#252836] bg-[#0B0C10]">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-22"
          style={{ backgroundImage: "url('/images/hero_banner.jpg')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B0C10]/70 via-[#0B0C10]/80 to-[#0B0C10]" />
        <StarfieldCanvas density={96} />

        <div className="relative mx-auto max-w-6xl px-5 py-20 md:py-28">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C8A253]/50 bg-[#141722]/90 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-widest text-[#E8C97A] backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5" />
            Parts 1A–3C Now Streaming · Interactive Universe v2 Live
          </div>

          <h1 className="font-serif-display mt-5 max-w-4xl text-4xl font-bold leading-[1.08] tracking-tight text-[#F4EFE6] md:text-6xl">
            Experience{" "}
            <span className="text-gold-shimmer">J.R.R. Tolkien&apos;s Entire Universe</span>{" "}
            From the First Note to Mount Doom
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#CFCAC0] md:text-lg">
            Watch <em>The Silmarillion Illustrated</em> free in 15 languages, explore our animated Atlas of Arda &amp;
            Royal Bloodlines, navigate all 26 Tolkien books and the 2023 Expanded <em>Letters</em>, and challenge
            yourself with daily Tolkien mini-games.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/universe"
              className="inline-flex items-center gap-2 rounded-xl bg-[#C8A253] px-6 py-3.5 text-sm font-bold text-[#0B0C10] shadow-lg shadow-[#C8A253]/20 transition hover:bg-[#E8C97A]"
            >
              <Compass className="h-4 w-4" /> Explore Interactive Universe
            </Link>
            <Link
              href="/games"
              className="inline-flex items-center gap-2 rounded-xl border border-[#C8A253]/60 bg-[#141722]/90 px-6 py-3.5 text-sm font-bold text-[#E8C97A] transition hover:bg-[#1E2334]"
            >
              <Gamepad2 className="h-4 w-4" /> Play Daily Arda-dle &amp; Quiz
            </Link>
            <a
              href={SITE.youtubeSubscribe}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-600/15 px-5 py-3.5 text-sm font-semibold text-red-100 transition hover:bg-red-600/25"
            >
              <Play className="h-4 w-4 fill-current" /> Subscribe on YouTube
            </a>
          </div>

          {/* Authority Metrics Ribbon */}
          <div className="mt-10 grid grid-cols-2 gap-3 border-t border-[#252836]/80 pt-7 sm:grid-cols-5">
            {[
              { val: "7 Films", label: "Parts 1A–3C Live Free" },
              { val: "26 Books", label: "Full Legendarium Canon" },
              { val: "25 Letters", label: "1981 + 2023 Expanded" },
              { val: "16 Guides", label: "Deep SEO Lore Wiki" },
              { val: "5 Games", label: "Arda-dle, Atlas & Synth" },
            ].map((m) => (
              <div key={m.label} className="rounded-xl border border-[#1E2230] bg-[#101219]/80 px-3.5 py-2.5 backdrop-blur-sm">
                <div className="font-serif-display text-lg font-bold text-[#E8C97A]">{m.val}</div>
                <div className="text-[11px] text-[#9E9A90]">{m.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. FOUR FLAGSHIP INTERACTIVE PORTALS */}
      <section className="mx-auto max-w-6xl px-5 py-14">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {PORTALS.map((p) => {
            const Icon = p.icon;
            return (
              <Link
                key={p.href}
                href={p.href}
                className="group flex flex-col justify-between rounded-2xl border border-[#252836] bg-[#12141B] p-6 transition hover:-translate-y-0.5 hover:border-[#C8A253] hover:shadow-xl hover:shadow-[#C8A253]/10"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#C8A253]">{p.tag}</span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1A1E2B] text-[#E8C97A] transition group-hover:bg-[#C8A253] group-hover:text-[#0B0C10]">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <h2 className="font-serif-display mt-3 text-xl font-bold text-[#F4EFE6] group-hover:text-[#E8C97A]">
                    {p.title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-[#A6A298]">{p.desc}</p>
                </div>
                <div className="mt-5 text-xs font-bold text-[#E8C97A]">{p.cta}</div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 2B. LINGUA ARDA — DUOLINGO-STYLE LANGUAGE ACADEMY SPOTLIGHT */}
      <section className="mx-auto max-w-6xl px-5 pb-14">
        <div className="relative overflow-hidden rounded-2xl border border-[#C8A253]/50 bg-gradient-to-r from-[#181C2B] via-[#12141B] to-[#1A1713] p-6 md:p-8 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C8A253]/50 bg-[#C8A253]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#E8C97A]">
                ✦ NEW · Duolingo-Style Middle-earth Language Trainer
              </div>
              <h2 className="font-serif-display mt-3 text-2xl font-bold text-[#F4EFE6] md:text-3xl">
                Learn Quenya, Sindarin, Khuzdul, Black Speech &amp; All 8 Tongues of Arda
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#CFCAC0]">
                Practice with voice audio, hearts, combos, and word-bank builders — plus forge your personal{" "}
                <strong>Elvish &amp; Dwarvish True Name</strong> and engrave phrases in live{" "}
                <strong>Angerthas Cirth Runes</strong>.
              </p>
            </div>
            <Link
              href="/languages"
              className="shrink-0 rounded-xl bg-[#C8A253] px-6 py-3.5 text-sm font-bold text-[#0B0C10] shadow-lg shadow-[#C8A253]/20 transition hover:bg-[#E8C97A]"
            >
              Start Learning Elvish Free →
            </Link>
          </div>
        </div>
      </section>

      {/* 3. LIVE INTERACTIVE ATLAS RIGHT ON HOMEPAGE */}
      <section className="mx-auto max-w-6xl px-5 pb-14">
        <InteractiveArdaMap />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#9E9A90]">
            Want the Six Ages Scrubber, Royal Bloodlines Explorer &amp; Live Music of the Ainur Synthesizer?
          </p>
          <Link href="/universe" className="text-xs font-bold text-[#E8C97A] hover:underline">
            Open Full Interactive Universe Studio →
          </Link>
        </div>
      </section>

      {/* 4. COMPLETE ILLUSTRATED CINEMA SERIES (PARTS 1A - 3C) */}
      <section id="episodes" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-[#C8A253]">
              The Silmarillion Illustrated · Parts 1A–3C Streaming Free
            </div>
            <h2 className="font-serif-display mt-1 text-3xl font-bold text-[#F4EFE6] md:text-4xl">
              Watch Every Illustrated Cinema Chapter
            </h2>
          </div>
          <a
            href={SITE.playlistUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl border border-[#C8A253]/50 bg-[#161923] px-4 py-2 text-xs font-bold text-[#E8C97A] hover:bg-[#1E2334]"
          >
            Binge Full Playlist on YouTube →
          </a>
        </div>

        <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {EPISODES.map((ep) => (
            <a
              key={ep.id}
              href={`https://youtu.be/${ep.youtubeId}`}
              target="_blank"
              rel="noreferrer"
              className="group overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B] transition hover:border-[#C8A253]"
            >
              <div className="relative aspect-video overflow-hidden bg-black">
                <img
                  src={ep.thumb}
                  alt={ep.title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </div>
              <div className="p-5">
                <div className="mb-2 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                  <span className="rounded-md bg-[#C8A253]/20 px-2 py-0.5 text-[#E8C97A]">{ep.part}</span>
                  <span className="text-[#9E9A90]">{ep.duration} · {ep.languages} Langs</span>
                </div>
                <h3 className="font-serif-display text-lg font-bold text-[#F4EFE6] group-hover:text-[#E8C97A]">
                  {ep.title}
                </h3>
                <div className="mt-0.5 text-xs font-medium text-[#C8A253]">{ep.subtitle}</div>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#A6A298]">{ep.summary}</p>
              </div>
            </a>
          ))}

          {/* Sleep & Study Marathon Feature Card (Full 16:9 thumbnail — never cropped!) */}
          <a
            href={`https://youtu.be/${SLEEP_MARATHON.youtubeId}`}
            target="_blank"
            rel="noreferrer"
            className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#C8A253]/50 bg-gradient-to-br from-[#191D2B] to-[#11131B] sm:col-span-2 lg:col-span-2"
          >
            <div className="grid h-full items-center md:grid-cols-12">
              <div className="relative aspect-video overflow-hidden bg-black md:col-span-7">
                <img
                  src={SLEEP_MARATHON.thumb}
                  alt={SLEEP_MARATHON.title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-col justify-center p-6 md:col-span-5">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#E8C97A]">
                  ✦ {SLEEP_MARATHON.duration} Ambient Rain Edition
                </span>
                <h3 className="font-serif-display mt-2 text-xl font-bold leading-snug text-[#F4EFE6] group-hover:text-[#E8C97A]">
                  {SLEEP_MARATHON.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#BEB9AF]">{SLEEP_MARATHON.subtitle}</p>
                <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#E8C97A]">
                  <Play className="h-3.5 w-3.5 fill-current" /> Stream 3-Hour Marathon Free →
                </div>
              </div>
            </div>
          </a>
        </div>

        {/* 4 Viral Lore Bridge & Debate Specials */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURED_SPECIALS.map((sp) => (
            <a
              key={sp.youtubeId}
              href={`https://youtu.be/${sp.youtubeId}`}
              target="_blank"
              rel="noreferrer"
              className="group overflow-hidden rounded-xl border border-[#252836] bg-[#12141B] transition hover:border-[#C8A253]"
            >
              <div className="relative aspect-video overflow-hidden bg-black">
                <img
                  src={sp.thumb}
                  alt={sp.title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute left-2.5 top-2.5 rounded bg-[#0B0C10]/85 px-2 py-0.5 text-[10px] font-bold text-[#E8C97A]">
                  {sp.tag}
                </span>
              </div>
              <div className="p-3.5">
                <div className="font-serif-display text-sm font-bold leading-snug text-[#F4EFE6] group-hover:text-[#E8C97A]">
                  {sp.title}
                </div>
                <div className="mt-1 text-[11px] text-[#9E9A90]">{sp.subtitle}</div>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* 5. INLINE 17-PAGE COLLECTOR'S ART BOOK FUNNEL */}
      <section className="mx-auto max-w-6xl px-5 py-8">
        <LeadMagnetStrip source="homepage-mid" />
      </section>

      {/* 6. 12-ARTICLE SEO LORE ENCYCLOPEDIA */}
      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-[#C8A253]">
              Deep SEO Lore Wiki ({LORE_ARTICLES.length} Illustrated Guides)
            </div>
            <h2 className="font-serif-display mt-1 text-3xl font-bold text-[#F4EFE6]">
              Essential Middle-earth Lore Guides
            </h2>
          </div>
          <Link href="/lore" className="text-xs font-bold text-[#E8C97A] hover:underline">
            Browse All {LORE_ARTICLES.length} Lore Guides →
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LORE_ARTICLES.slice(0, 6).map((a) => (
            <Link
              key={a.slug}
              href={`/lore/${a.slug}`}
              className="group rounded-2xl border border-[#252836] bg-[#12141B] p-5 transition hover:border-[#C8A253]"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A253]">
                {a.category} · {a.readTime}
              </div>
              <h3 className="font-serif-display mt-2 text-lg font-bold leading-snug text-[#F4EFE6] group-hover:text-[#E8C97A]">
                {a.title}
              </h3>
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#A6A298]">{a.description}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* 7. OFFICIAL STARLIGHT MERCH COLLECTION (SHOPIFY + PRINTFUL + SHINEON) */}
      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#C8A253]">
              <ShoppingBag className="h-3.5 w-3.5" /> Official Chronicles of Arda Collection
            </div>
            <h2 className="font-serif-display mt-1 text-3xl font-bold text-[#F4EFE6]">
              Wear the Light of the Elder Days
            </h2>
          </div>
          <Link
            href="/shop"
            className="rounded-xl bg-[#C8A253] px-4 py-2 text-xs font-bold text-[#0B0C10] transition hover:bg-[#E8C97A]"
          >
            Browse Full Merch Store →
          </Link>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {MERCH_ITEMS.slice(0, 4).map((item) => (
            <a
              key={item.title}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="group overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B] transition hover:border-[#C8A253]"
            >
              <div className="aspect-square overflow-hidden bg-[#0A0B0F]">
                <img
                  src={item.image}
                  alt={item.title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </div>
              <div className="p-4">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#C8A253]">{item.category}</div>
                <div className="font-serif-display mt-1 text-sm font-bold text-[#F4EFE6] group-hover:text-[#E8C97A]">
                  {item.title}
                </div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#E8C97A]">{item.price}</span>
                  <span className="text-[#9E9A90] group-hover:text-[#F4EFE6]">Shop Now →</span>
                </div>
              </div>
            </a>
          ))}
        </div>

        <div className="mt-10">
          <ViralShareBar
            title="Chronicles of Arda — Interactive Tolkien Universe, 26 Books, Letters & Mini-Games"
            text="Just found this incredible interactive Tolkien hub with an animated Atlas of Arda, all 26 books, Letters explorer, daily Arda-dle & illustrated Silmarillion series:"
            path="/"
          />
        </div>
      </section>
    </div>
  );
}
