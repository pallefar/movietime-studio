import type { Metadata } from "next";
import { LORE_ARTICLES, SITE } from "@/lib/content";
import { LoreDirectory } from "@/components/LoreDirectory";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";

export const metadata: Metadata = {
  title: "Middle-earth & Silmarillion Lore Encyclopedia (16 Deep Guides)",
  description:
    "Explore all 16 illustrated Tolkien lore deep-dives: Morgoth, Fëanor & the Silmarils, Gandalf's origin as Olórin, Galadriel, Balrogs, Ungoliant, Tom Bombadil, Beren & Lúthien, Gondolin, War of Wrath, and Númenor.",
  alternates: { canonical: `${SITE.url}/lore` },
  openGraph: {
    title: "Chronicles of Arda — Complete Middle-earth Lore Encyclopedia",
    description: "16 canonical illustrated Tolkien guides with embedded videos & FAQ schema.",
    images: [{ url: "/images/plates/gondolin.jpg", width: 1376, height: 768, alt: "Middle-earth & Silmarillion Lore Encyclopedia" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/images/plates/gondolin.jpg"],
  },
};

export default function LoreIndexPage() {
  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Chronicles of Arda Lore Encyclopedia",
    url: `${SITE.url}/lore`,
    numberOfItems: LORE_ARTICLES.length,
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-5 py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionLd) }} />
      <div className="max-w-3xl">
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
          Canonical Encyclopedia · {LORE_ARTICLES.length} Illustrated Deep Dives
        </div>
        <h1 className="font-serif-display mt-2 text-4xl font-bold leading-tight text-[#F1E9DA] md:text-5xl">
          The Complete Middle-earth Lore Wiki
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#D0C6B4]">
          Every major Dark Lord, ancient relic, mystery, and cataclysm across all Ages — paired with our illustrated
          YouTube episodes and primary citations from Tolkien&apos;s books &amp; Letters.
        </p>
      </div>

      <LoreDirectory />

      <LeadMagnetStrip source="lore-index" />
    </div>
  );
}
