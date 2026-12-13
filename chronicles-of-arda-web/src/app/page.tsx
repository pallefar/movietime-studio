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
import { ChapterReveal } from "@/components/ChapterReveal";
import { CornerFlourishes, FiligreeDivider, StarOfFeanor } from "@/components/TolkienOrnaments";
import { ArrowDown, Play } from "lucide-react";

const GREAT_TOMES = [
  {
    numeral: "I",
    href: "/universe",
    title: "The Atlas & The Six Ages",
    subtitle: "Walk from the Timeless Halls to Mount Doom · Bloodlines, Silmarils & Music of the Ainur",
    image: "/images/plates/gondolin.jpg",
  },
  {
    numeral: "II",
    href: "/languages",
    title: "Lingua Arda · Eight Tongues",
    subtitle: "Learn Quenya, Sindarin, Khuzdul & Black Speech · Forge Your Elvish Name & Cirth Runes",
    image: "/images/plates/doriath.jpg",
  },
  {
    numeral: "III",
    href: "/canon",
    title: "26 Volumes & 25 Letters",
    subtitle: "Every Middle-earth Book from 1937 to 2023 · Custom Reading Paths & Personal Checklist",
    image: "/images/plates/numenor.jpg",
  },
  {
    numeral: "IV",
    href: "/games",
    title: "Trials of the Loremaster",
    subtitle: "Daily Arda-dle · Order of the Ages · Discover Your Great House of the First Age",
    image: "/images/plates/angband.jpg",
  },
];

export default function HomePage() {
  const liveEps = EPISODES.filter((e) => Boolean(e.youtubeId));
  const videoListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "The Silmarillion Illustrated — Live Episodes (Parts I–IV)",
    numberOfItems: liveEps.length,
    itemListElement: liveEps.map((ep, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      item: {
        "@type": "VideoObject",
        name: `${ep.part}: ${ep.title}`,
        description: ep.summary,
        thumbnailUrl: ep.thumb ? `${SITE.url}${ep.thumb}` : `https://i.ytimg.com/vi/${ep.youtubeId}/hqdefault.jpg`,
        contentUrl: `https://youtu.be/${ep.youtubeId}`,
        embedUrl: `https://www.youtube.com/embed/${ep.youtubeId}`,
        uploadDate: "2026-11-01T00:00:00Z",
      },
    })),
  };

  return (
    <div className="bg-[#080706] text-[#F1E9DA]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(videoListLd) }} />
      {/* SUBTLE GILDED INVITATION RIBBON */}
      <div className="border-b border-[#2A241B] bg-[#0E0C09] px-4 py-2 text-center font-book text-sm text-[#D8CEBC]">
        <span className="font-serif-display text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E7CA88]">
          Part IV Live · Part V Beren &amp; Lúthien Next
        </span>
        <span className="mx-2 text-[#5C4E37]">·</span>
        Win an Official First Age Hoodie or Starlight Crest Necklace + Instant 17-Page Art Book{" "}
        <Link href="/giveaway" className="ml-1.5 font-semibold text-[#E7CA88] underline decoration-[#C8A15A]/60 underline-offset-4 hover:text-[#FFF3D1]">
          Enter the Giveaway
        </Link>
      </div>

      {/* =====================================================================
          PROLOGUE — FULL-VIEWPORT ILLUMINATED TITLE PLATE
         ===================================================================== */}
      <section className="relative flex min-h-[84vh] items-center justify-center overflow-hidden border-b border-[#2A241B]">
        {/* Full-bleed atmospheric painted horizon (text-free Valinor & Two Trees oil painting) */}
        <div
          className="absolute inset-0 scale-105 bg-cover bg-center opacity-42"
          style={{ backgroundImage: "url('/images/plates/valinor.jpg')" }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(24,19,12,0.28)_0%,rgba(8,7,6,0.86)_72%,#080706_100%)]" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080706]/70 via-transparent to-[#080706]" />
        <StarfieldCanvas density={72} />

        {/* Delicate museum perimeter frame */}
        <div className="pointer-events-none absolute inset-4 hidden border border-[#C8A15A]/18 md:block">
          <CornerFlourishes />
        </div>

        <div className="relative z-10 mx-auto max-w-4xl px-6 py-24 text-center">
          <div className="mx-auto inline-flex items-center gap-3 text-[#C8A15A]">
            <span className="h-[1px] w-10 bg-[#C8A15A]/55" />
            <StarOfFeanor className="h-4 w-4 text-[#E7CA88]" />
            <span className="font-serif-display text-[11px] uppercase tracking-[0.32em] text-[#E7CA88]">
              An Illuminated Chronicle of Arda
            </span>
            <StarOfFeanor className="h-4 w-4 text-[#E7CA88]" />
            <span className="h-[1px] w-10 bg-[#C8A15A]/55" />
          </div>

          <h1 className="font-serif-display mt-7 text-4xl font-semibold leading-[1.1] tracking-[0.06em] text-[#F4ECDD] sm:text-6xl md:text-[68px]">
            Before the Ring,
            <span className="text-gold-shimmer mt-1 block">There Was the Music.</span>
          </h1>

          <p className="font-book mx-auto mt-6 max-w-2xl text-xl italic leading-relaxed text-[#D8CEBC] sm:text-2xl">
            Step through the ages of J.R.R. Tolkien&apos;s Legendarium — from the first sung note of Eru Ilúvatar
            beneath the Two Trees of Valinor to the fires of Mount Doom.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <a
              href="#chapter-one"
              className="inline-flex items-center gap-2.5 border border-[#C8A15A] bg-[#C8A15A] px-7 py-3.5 font-serif-display text-xs font-bold uppercase tracking-[0.18em] text-[#080706] shadow-[0_12px_36px_rgba(200,161,90,0.22)] transition hover:bg-[#E7CA88]"
            >
              Begin the Journey <ArrowDown className="h-3.5 w-3.5" />
            </a>
            <a
              href="#screening-room"
              className="inline-flex items-center gap-2.5 border border-[#C8A15A]/55 bg-[#100E0B]/80 px-7 py-3.5 font-serif-display text-xs font-semibold uppercase tracking-[0.18em] text-[#E7CA88] backdrop-blur-sm transition hover:border-[#E7CA88] hover:bg-[#191510]"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Watch Parts I–IV Free ({liveEps.length} Films)
            </a>
          </div>

          <div className="mt-14 font-book text-sm italic tracking-wider text-[#9A9080]">
            {liveEps.length} illustrated films live (Parts I–IV) · Twenty-six canonical volumes · Eight invented languages · One living atlas
          </div>
        </div>
      </section>

      {/* =====================================================================
          CHAPTER I — BEFORE THE BEGINNING (EDITORIAL ILLUMINATED SPREAD)
         ===================================================================== */}
      <section id="chapter-one" className="scroll-mt-20 py-24">
        <div className="mx-auto max-w-6xl px-6">
          <ChapterReveal>
            <FiligreeDivider label="Chapter I · Ainulindalë" className="mb-14" />

            <div className="grid items-center gap-12 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <div className="font-serif-display text-[11px] uppercase tracking-[0.26em] text-[#C8A15A]">
                  Before Time &amp; The Timeless Halls
                </div>
                <h2 className="font-serif-display mt-3 text-3xl font-semibold leading-tight text-[#F4ECDD] md:text-4xl">
                  The World Was Not Built by Hammer — It Was Sung Into Being
                </h2>
                <p className="font-book drop-cap mt-6 text-xl leading-relaxed text-[#D8CEBC]">
                  Long before Sauron forged the One Ring — before the Sun first climbed above the western sea — Eru
                  Ilúvatar unveiled a Great Music to the angelic Ainur. Only Melkor, mightiest of his peers, wove proud
                  discord into the harmony, sparking a cosmic struggle that would shatter the Two Lamps, poison the Two
                  Trees of Valinor, and echo across ten thousand years of Middle-earth.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-6">
                  <Link
                    href="/universe"
                    className="font-serif-display border-b border-[#C8A15A] pb-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#E7CA88] transition hover:text-[#FFF3D1]"
                  >
                    Play the Music of the Ainur →
                  </Link>
                  <a
                    href="https://youtu.be/tN6g2emuL1U"
                    target="_blank"
                    rel="noreferrer"
                    className="font-serif-display text-xs uppercase tracking-[0.18em] text-[#9A9080] transition hover:text-[#E7CA88]"
                  >
                    Watch Part IA (46 min)
                  </a>
                </div>
              </div>

              <div className="relative lg:col-span-6">
                <div className="relative overflow-hidden border border-[#C8A15A]/28 bg-[#0C0A08] p-2 shadow-2xl">
                  <div className="relative aspect-[16/10] overflow-hidden">
                    <img
                      src="/images/plates/timeless_halls.jpg"
                      alt="Ainulindalë — The Timeless Halls & The Music of the Ainur"
                      className="h-full w-full object-cover"
                    />
                    <div className="cinema-vignette pointer-events-none absolute inset-0" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between font-book text-sm italic text-[#9A9080]">
                  <span>Plate I — The Flame Imperishable &amp; The First Discord</span>
                  <span className="font-serif-display text-[10px] not-italic tracking-[0.2em] text-[#C8A15A]">
                    PART IA
                  </span>
                </div>
              </div>
            </div>
          </ChapterReveal>
        </div>
      </section>

      {/* =====================================================================
          CHAPTER II — THE TWO TREES, THE SILMARILS & THE OATH
         ===================================================================== */}
      <section className="border-y border-[#231E17] bg-[#0C0A08] py-24">
        <div className="mx-auto max-w-6xl px-6">
          <ChapterReveal>
            <FiligreeDivider label="Chapter II · Quenta Silmarillion" className="mb-14" />

            <div className="grid items-center gap-12 lg:grid-cols-12">
              <div className="order-2 lg:order-1 lg:col-span-6">
                <div className="grid grid-cols-12 gap-3">
                  <div className="col-span-12 overflow-hidden border border-[#C8A15A]/28 bg-[#080706] p-1.5">
                    <div className="relative aspect-video overflow-hidden">
                      <img
                        src="/images/plates/silmarils.jpg"
                        alt="The Three Silmarils of Fëanor"
                        className="h-full w-full object-cover"
                      />
                      <div className="cinema-vignette pointer-events-none absolute inset-0" />
                    </div>
                  </div>
                  <div className="col-span-6 overflow-hidden border border-[#2C261D] bg-[#080706] p-1">
                    <div className="relative aspect-video overflow-hidden">
                      <img
                        src="/images/plates/tirion.jpg"
                        alt="Tirion upon Túna beneath the Two Trees"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>
                  <div className="col-span-6 overflow-hidden border border-[#2C261D] bg-[#080706] p-1">
                    <div className="relative aspect-video overflow-hidden">
                      <img
                        src="/images/plates/helcaraxe.jpg"
                        alt="The Flight of the Noldor across the Helcaraxë"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="order-1 lg:order-2 lg:col-span-6">
                <div className="font-serif-display text-[11px] uppercase tracking-[0.26em] text-[#C8A15A]">
                  Years of the Trees &amp; The First Age
                </div>
                <h2 className="font-serif-display mt-3 text-3xl font-semibold leading-tight text-[#F4ECDD] md:text-4xl">
                  Three Jewels of Living Light That Doomed an Entire Age
                </h2>
                <p className="font-book drop-cap mt-6 text-xl leading-relaxed text-[#D8CEBC]">
                  Inside three imperishable crystals, Fëanor trapped the mingled silver and gold of Telperion and
                  Laurelin. When Morgoth and the void-spider Ungoliant drank the Trees dry and fled with the jewels,
                  Fëanor swore an Oath that drove the Noldor across the shrieking ice of the Helcaraxë — igniting five
                  centuries of love, betrayal, and heroism from Fingolfin and Beren &amp; Lúthien to Gondolin.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-6">
                  <Link
                    href="/universe"
                    className="font-serif-display border-b border-[#C8A15A] pb-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#E7CA88] transition hover:text-[#FFF3D1]"
                  >
                    Trace All Three Silmarils &amp; Bloodlines →
                  </Link>
                  <Link
                    href="/lore/feanor-and-the-silmarils"
                    className="font-serif-display text-xs uppercase tracking-[0.18em] text-[#9A9080] transition hover:text-[#E7CA88]"
                  >
                    Read the Silmaril Chronicle
                  </Link>
                </div>
              </div>
            </div>
          </ChapterReveal>
        </div>
      </section>

      {/* =====================================================================
          CHAPTER III — THE CARTOGRAPHER'S TABLE (HAND-DRAWN ATLAS OF ARDA)
         ===================================================================== */}
      <section className="py-24">
        <div className="mx-auto max-w-6xl px-6">
          <ChapterReveal>
            <FiligreeDivider label="Chapter III · The Cartographer's Table" className="mb-8" />
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <h2 className="font-serif-display text-3xl font-semibold text-[#F4ECDD] md:text-4xl">
                Chart Every Realm Across the Broken World
              </h2>
              <p className="font-book mt-3 text-lg italic text-[#B6AC9A]">
                Select any beacon upon the parchment to inspect its chronicle, key figures, and illustrated film — or
                filter by Age to watch how migrations and cataclysms reshaped Arda.
              </p>
            </div>

            <InteractiveArdaMap />

            <div className="mt-6 text-center">
              <Link
                href="/universe"
                className="font-serif-display inline-block border-b border-[#C8A15A]/70 pb-1 text-xs uppercase tracking-[0.2em] text-[#E7CA88] transition hover:border-[#E7CA88] hover:text-[#FFF3D1]"
              >
                Open Full Interactive Universe Studio (Ages, Bloodlines, Power Scale &amp; Elvish Audio) →
              </Link>
            </div>
          </ChapterReveal>
        </div>
      </section>

      {/* =====================================================================
          CHAPTER IV — THE FOUR GREAT TOMES (ILLUSTRATED BOOK-PLATE PORTALS)
         ===================================================================== */}
      <section className="border-y border-[#231E17] bg-[#0B0A08] py-24">
        <div className="mx-auto max-w-6xl px-6">
          <ChapterReveal>
            <FiligreeDivider label="Chapter IV · Enter the Archives" className="mb-8" />
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <h2 className="font-serif-display text-3xl font-semibold text-[#F4ECDD] md:text-4xl">
                Four Paths to Master Tolkien&apos;s Legendarium
              </h2>
              <p className="font-book mt-3 text-lg italic text-[#B6AC9A]">
                Study the invented tongues, build your personal 26-book reading order, explore Tolkien&apos;s own
                letters, or test your lore in daily trials.
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {GREAT_TOMES.map((tome) => (
                <Link
                  key={tome.href}
                  href={tome.href}
                  className="group relative flex min-h-[380px] flex-col justify-end overflow-hidden border border-[#C8A15A]/30 bg-[#110F0C] p-6 transition duration-500 hover:-translate-y-1 hover:border-[#E7CA88] hover:shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
                >
                  <img
                    src={tome.image}
                    alt={tome.title}
                    className="absolute inset-0 h-full w-full object-cover opacity-38 transition duration-700 group-hover:scale-105 group-hover:opacity-50"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#080706] via-[#080706]/82 to-[#080706]/25" />
                  <div className="pointer-events-none absolute inset-2.5 border border-[#C8A15A]/22 transition group-hover:border-[#E7CA88]/50" />

                  <div className="relative z-10">
                    <div className="font-serif-display text-[11px] font-semibold uppercase tracking-[0.3em] text-[#C8A15A]">
                      Tome {tome.numeral}
                    </div>
                    <h3 className="font-serif-display mt-2 text-2xl font-semibold leading-snug text-[#F4ECDD] transition group-hover:text-[#E7CA88]">
                      {tome.title}
                    </h3>
                    <div className="mt-3 h-[1px] w-10 bg-[#C8A15A]/60 transition-all duration-300 group-hover:w-16" />
                    <p className="font-book mt-3 text-base leading-snug text-[#C5BAA7]">{tome.subtitle}</p>
                    <div className="mt-5 font-serif-display text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E7CA88]">
                      Open Tome →
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </ChapterReveal>
        </div>
      </section>

      {/* =====================================================================
          CHAPTER V — THE SCREENING ROOM (CRITERION-STYLE CINEMA GALLERY)
         ===================================================================== */}
      <section id="screening-room" className="scroll-mt-20 py-24">
        <div className="mx-auto max-w-6xl px-6">
          <ChapterReveal>
            <FiligreeDivider label="Chapter V · The Screening Room" className="mb-8" />
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-serif-display text-3xl font-semibold text-[#F4ECDD] md:text-4xl">
                  The Silmarillion Illustrated · Parts I–III
                </h2>
                <p className="font-book mt-2 text-lg italic text-[#B6AC9A]">
                  Feature-length illustrated cinema narrated in British chronicle style with global subtitles in 15
                  languages — streaming free on YouTube.
                </p>
              </div>
              <a
                href={SITE.playlistUrl}
                target="_blank"
                rel="noreferrer"
                className="font-serif-display border border-[#C8A15A]/60 px-4 py-2 text-[11px] uppercase tracking-[0.18em] text-[#E7CA88] transition hover:bg-[#C8A15A] hover:text-[#080706]"
              >
                Full Series Playlist →
              </a>
            </div>

            {/* 7 Feature Films */}
            <div className="mt-10 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {EPISODES.map((ep) => (
                <a
                  key={ep.id}
                  href={`https://youtu.be/${ep.youtubeId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="group block border border-[#2A241B] bg-[#100E0B] transition hover:border-[#C8A15A]"
                >
                  <div className="relative aspect-video overflow-hidden bg-black">
                    <img
                      src={ep.thumb}
                      alt={ep.title}
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-5">
                    <div className="flex items-center justify-between font-serif-display text-[10px] uppercase tracking-[0.2em] text-[#C8A15A]">
                      <span>{ep.part}</span>
                      <span className="text-[#8A8070]">{ep.duration}</span>
                    </div>
                    <h3 className="font-serif-display mt-2 text-lg font-semibold text-[#F4ECDD] transition group-hover:text-[#E7CA88]">
                      {ep.title}
                    </h3>
                    <p className="font-book mt-1.5 line-clamp-2 text-base leading-snug text-[#ABA08E]">
                      {ep.summary}
                    </p>
                  </div>
                </a>
              ))}

              {/* 3-Hour Sleep & Study Rain Edition (Uncropped 16:9 Cinema Frame) */}
              <a
                href={`https://youtu.be/${SLEEP_MARATHON.youtubeId}`}
                target="_blank"
                rel="noreferrer"
                className="group border border-[#C8A15A]/45 bg-[#120F0B] transition hover:border-[#E7CA88] sm:col-span-2 lg:col-span-2"
              >
                <div className="grid h-full items-center md:grid-cols-12">
                  <div className="relative aspect-video overflow-hidden bg-black md:col-span-7">
                    <img
                      src={SLEEP_MARATHON.thumb}
                      alt={SLEEP_MARATHON.title}
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-6 md:col-span-5">
                    <div className="font-serif-display text-[10px] uppercase tracking-[0.24em] text-[#E7CA88]">
                      Nocturne Edition · {SLEEP_MARATHON.duration}
                    </div>
                    <h3 className="font-serif-display mt-2 text-xl font-semibold leading-snug text-[#F4ECDD] transition group-hover:text-[#E7CA88]">
                      {SLEEP_MARATHON.title}
                    </h3>
                    <p className="font-book mt-2 text-base italic text-[#B6AC9A]">{SLEEP_MARATHON.subtitle}</p>
                    <div className="mt-5 inline-flex items-center gap-2 font-serif-display text-[11px] uppercase tracking-[0.16em] text-[#E7CA88]">
                      <Play className="h-3.5 w-3.5 fill-current" /> Stream Nocturne Edition →
                    </div>
                  </div>
                </div>
              </a>
            </div>

            {/* 4 Monographs & Bridge Films */}
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURED_SPECIALS.map((sp) => (
                <a
                  key={sp.youtubeId}
                  href={`https://youtu.be/${sp.youtubeId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="group border border-[#241F18] bg-[#0E0C0A] transition hover:border-[#C8A15A]/80"
                >
                  <div className="aspect-video overflow-hidden bg-black">
                    <img
                      src={sp.thumb}
                      alt={sp.title}
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-4">
                    <div className="font-serif-display text-[10px] uppercase tracking-[0.2em] text-[#C8A15A]">
                      {sp.tag}
                    </div>
                    <div className="font-serif-display mt-1.5 text-sm font-semibold leading-snug text-[#F1E9DA] group-hover:text-[#E7CA88]">
                      {sp.title}
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </ChapterReveal>
        </div>
      </section>

      {/* =====================================================================
          CHAPTER VI — THE LORE ARCHIVES & WAX-SEALED COLLECTOR'S FOLIO
         ===================================================================== */}
      <section className="border-t border-[#231E17] bg-[#0B0A08] py-24">
        <div className="mx-auto max-w-6xl space-y-20 px-6">
          <ChapterReveal>
            <FiligreeDivider label="Chapter VI · The Lore Archives & Collector's Folio" className="mb-12" />
            <LeadMagnetStrip source="homepage-folio" />
          </ChapterReveal>

          <ChapterReveal>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="font-serif-display text-[11px] uppercase tracking-[0.24em] text-[#C8A15A]">
                  The Lore Archives · {LORE_ARTICLES.length} Illustrated Chronicles
                </div>
                <h2 className="font-serif-display mt-1 text-3xl font-semibold text-[#F4ECDD]">
                  Deep Monographs of the Elder Days
                </h2>
              </div>
              <Link
                href="/lore"
                className="font-serif-display text-xs uppercase tracking-[0.18em] text-[#E7CA88] hover:underline"
              >
                Read All {LORE_ARTICLES.length} Chronicles →
              </Link>
            </div>

            <div className="mt-8 grid gap-x-8 gap-y-6 border-t border-[#2A241B] pt-8 md:grid-cols-2 lg:grid-cols-3">
              {LORE_ARTICLES.slice(0, 6).map((a) => (
                <Link
                  key={a.slug}
                  href={`/lore/${a.slug}`}
                  className="group block border-b border-[#1E1A14] pb-5 transition hover:border-[#C8A15A]/60"
                >
                  <div className="font-serif-display text-[10px] uppercase tracking-[0.22em] text-[#C8A15A]">
                    {a.category} · {a.readTime}
                  </div>
                  <h3 className="font-serif-display mt-2 text-lg font-semibold leading-snug text-[#F1E9DA] transition group-hover:text-[#E7CA88]">
                    {a.title}
                  </h3>
                  <p className="font-book mt-2 line-clamp-2 text-base leading-relaxed text-[#A39887]">
                    {a.description}
                  </p>
                </Link>
              ))}
            </div>
          </ChapterReveal>

          {/* CHAPTER VII — THE ARTISAN'S TREASURY */}
          <ChapterReveal>
            <FiligreeDivider label="Chapter VII · The Artisan's Treasury" className="mb-10" />
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-serif-display text-3xl font-semibold text-[#F4ECDD]">
                  Relics &amp; Apparel of the Elder Days
                </h2>
                <p className="font-book mt-1 text-lg italic text-[#B6AC9A]">
                  Heavyweight illustrated garments, engraved Starlight Crest pendants, and Two Trees study pieces —
                  shipped worldwide via{" "}
                  <a href={SITE.shopifyStore} target="_blank" rel="noreferrer" className="text-[#E7CA88] underline">
                    shop.chroniclesofarda.com
                  </a>
                  .
                </p>
              </div>
              <Link
                href="/shop"
                className="font-serif-display border border-[#C8A15A]/60 px-4 py-2 text-[11px] uppercase tracking-[0.18em] text-[#E7CA88] transition hover:bg-[#C8A15A] hover:text-[#080706]"
              >
                Enter the Treasury →
              </Link>
            </div>

            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {MERCH_ITEMS.slice(0, 4).map((item) => (
                <a
                  key={item.title}
                  href={`${SITE.shopifyStore}/discount/ARDA15?utm_source=chronicles_web&utm_medium=homepage_treasury&utm_campaign=arda15_launch`}
                  target="_blank"
                  rel="noreferrer"
                  className="group border border-[#2A241B] bg-[#100E0B] transition hover:border-[#C8A15A]"
                >
                  <div className="aspect-square overflow-hidden bg-[#080706]">
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-4">
                    <div className="font-serif-display text-[10px] uppercase tracking-[0.2em] text-[#C8A15A]">
                      {item.category}
                    </div>
                    <div className="font-serif-display mt-1.5 text-sm font-semibold text-[#F1E9DA] group-hover:text-[#E7CA88]">
                      {item.title}
                    </div>
                    <div className="mt-2.5 flex items-center justify-between font-book text-sm">
                      <span className="font-semibold text-[#E7CA88]">{item.price} <span className="text-[10px] text-emerald-400">(-15%)</span></span>
                      <span className="italic text-[#9A9080] group-hover:text-[#F1E9DA]">Inspect Relic →</span>
                    </div>
                  </div>
                </a>
              ))}
            </div>

            <div className="mt-12">
              <ViralShareBar
                title="Chronicles of Arda — An Illuminated Journey Through J.R.R. Tolkien's Universe"
                text="Step through the Six Ages of Arda with a hand-drawn interactive map, 8-language Elvish academy, all 26 Tolkien books, 25 Letters & illustrated Silmarillion cinema:"
                path="/"
              />
            </div>
          </ChapterReveal>
        </div>
      </section>
    </div>
  );
}
