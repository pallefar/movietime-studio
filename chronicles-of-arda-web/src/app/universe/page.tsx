import type { Metadata } from "next";
import Link from "next/link";
import { LORE_ARTICLES, SITE } from "@/lib/content";
import { AgesScrubber } from "@/components/AgesScrubber";
import { InteractiveArdaMap } from "@/components/InteractiveArdaMap";
import { FamilyTreeExplorer } from "@/components/FamilyTreeExplorer";
import { SilmarilTracker } from "@/components/SilmarilTracker";
import { CosmicPowerComparator } from "@/components/CosmicPowerComparator";
import { ElvishPronunciationDeck } from "@/components/ElvishPronunciationDeck";
import { AinulindaleSynth } from "@/components/AinulindaleSynth";
import { ViralShareBar } from "@/components/ViralShareBar";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";

export const metadata: Metadata = {
  title: "Interactive Tolkien Universe — Atlas of Arda, Ages, Bloodlines & Ainulindalë Synth",
  description:
    "Understand J.R.R. Tolkien's entire universe from start to finish with interactive motion graphics: the Six Ages scrubber, animated Atlas of Arda, Royal Bloodlines explorer, and live Music of the Ainur synthesizer.",
  alternates: { canonical: `${SITE.url}/universe` },
  openGraph: {
    title: "Interactive Tolkien Universe — Map of Arda, Bloodlines & Music of the Ainur",
    description: "Explore every Age, Realm, and Royal Bloodline from Valinor to Mount Doom.",
    images: [{ url: "/images/plates/numenor.jpg", width: 1376, height: 768, alt: "Interactive Tolkien Universe — Atlas of Arda" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/images/plates/numenor.jpg"],
  },
};

export default function UniversePage() {
  return (
    <div className="mx-auto max-w-6xl space-y-12 px-5 py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
            Start-to-Finish Interactive Legendarium Hub
          </div>
          <h1 className="font-serif-display mt-2 text-4xl font-bold leading-tight text-[#F1E9DA] md:text-5xl">
            Understand Tolkien&apos;s Entire Universe — Visually &amp; Interactively
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#D0C6B4]">
            Scrub across all Six Ages from Before Time to Mount Doom, explore our animated SVG Atlas of Arda, trace
            Royal Bloodlines from Finwë &amp; Lúthien to Elrond &amp; Aragorn, and play the live Music of the Ainur.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/games"
            className="rounded-xl bg-[#C8A15A] px-4 py-2.5 text-xs font-bold text-[#080706] transition hover:bg-[#E7CA88]"
          >
            Play Middle-earth Mini-Games →
          </Link>
          <Link
            href="/canon"
            className="rounded-xl border border-[#C8A15A]/60 bg-[#181511] px-4 py-2.5 text-xs font-bold text-[#E7CA88] transition hover:bg-[#23283A]"
          >
            All 26 Books &amp; Letters
          </Link>
        </div>
      </div>

      <ViralShareBar
        title="Interactive Tolkien Universe — Atlas, Bloodlines & Ainulindalë Synth"
        text="Explore Tolkien's entire universe from Before Time to Mount Doom with an interactive map, family tree & Music of the Ainur synth:"
        path="/universe"
      />

      {/* 1. Six Ages Scrubber */}
      <AgesScrubber />

      {/* 2. Animated SVG Atlas of Arda */}
      <InteractiveArdaMap />

      {/* 3. Interactive Royal Bloodlines Explorer */}
      <FamilyTreeExplorer />

      {/* 4. Interactive Fate of All Three Silmarils */}
      <SilmarilTracker />

      {/* 5. Cosmic Power & Mythic Scale Comparator */}
      <CosmicPowerComparator />

      {/* 6. Interactive Quenya & Sindarin Pronunciation Coach */}
      <ElvishPronunciationDeck />

      {/* 7. Interactive Music of the Ainur Synthesizer */}
      <AinulindaleSynth />

      {/* 5. Complete 12-Article SEO Encyclopedia Directory */}
      <section className="pt-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
              Deep-Dive Lore Encyclopedia ({LORE_ARTICLES.length} Illustrated Guides)
            </div>
            <h2 className="font-serif-display mt-1 text-3xl font-bold text-[#F1E9DA]">
              Explore Every Key Figure, Relic &amp; Cataclysm
            </h2>
          </div>
          <Link href="/letters" className="text-xs font-bold text-[#E7CA88] hover:underline">
            Read Tolkien&apos;s Letters Archive →
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LORE_ARTICLES.map((a) => (
            <Link
              key={a.slug}
              href={`/lore/${a.slug}`}
              className="group overflow-hidden rounded-2xl border border-[#2C261D] bg-[#110F0C] transition hover:border-[#C8A15A]"
            >
              <div className="aspect-[16/9] overflow-hidden bg-[#060605]">
                <img
                  src={a.image}
                  alt={a.title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </div>
              <div className="p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">
                  {a.category} · {a.readTime}
                </div>
                <h3 className="font-serif-display mt-1 text-base font-bold leading-snug text-[#F1E9DA] group-hover:text-[#E7CA88]">
                  {a.title}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-xs text-[#9A9080]">{a.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <LeadMagnetStrip source="universe-hub" />
    </div>
  );
}
