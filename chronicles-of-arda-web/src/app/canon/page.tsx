import type { Metadata } from "next";
import Link from "next/link";
import { TOLKIEN_BOOKS } from "@/lib/canon-data";
import { SITE } from "@/lib/content";
import { CanonExplorer } from "@/components/CanonExplorer";
import { ViralShareBar } from "@/components/ViralShareBar";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";

export const metadata: Metadata = {
  title: "All 26 Tolkien Middle-earth Books & Reading Order Guide",
  description:
    "The complete interactive guide to all 26 books of J.R.R. Tolkien's Middle-earth Legendarium — from The Hobbit & LOTR to The Silmarillion, all 12 volumes of The History of Middle-earth, The Nature of Middle-earth, and the 2023 Expanded Letters.",
  alternates: { canonical: `${SITE.url}/canon` },
  openGraph: {
    title: "Complete 26-Book Tolkien Legendarium & Interactive Reading Order",
    description:
      "Track every Middle-earth book you have read, build your chronological or beginner reading path, and watch our illustrated series alongside.",
    images: [{ url: "/images/plates/tirion.jpg", width: 1376, height: 768, alt: "All 26 Tolkien Middle-earth Books" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/images/plates/tirion.jpg"],
  },
};

export default function CanonPage() {
  const itemListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Complete J.R.R. Tolkien Middle-earth Legendarium Bibliography",
    numberOfItems: TOLKIEN_BOOKS.length,
    itemListElement: TOLKIEN_BOOKS.map((b, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: `${b.title} (${b.year})`,
    })),
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListLd) }} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
            Complete Middle-earth Bibliography · 1937–2023
          </div>
          <h1 className="font-serif-display mt-2 text-4xl font-bold leading-tight text-[#F1E9DA] md:text-5xl">
            Every J.R.R. Tolkien Middle-earth Book &amp; Reading Order
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#D0C6B4]">
            From <em>The Hobbit</em> and <em>The Lord of the Rings</em> to <em>The Silmarillion</em>, all 12 volumes of{" "}
            <em>The History of Middle-earth</em>, <em>The Nature of Middle-earth</em> (2021), <em>The Fall of Númenor</em>{" "}
            (2022), and the 2023 Revised &amp; Expanded <em>Letters</em>.
          </p>
        </div>

        <Link
          href="/letters"
          className="rounded-xl border border-[#C8A15A]/60 bg-[#181511] px-4 py-2.5 text-xs font-bold text-[#E7CA88] transition hover:bg-[#23283A]"
        >
          Explore Tolkien&apos;s Letters Archive →
        </Link>
      </div>

      <div className="mt-6">
        <ViralShareBar
          title="Complete 26-Book J.R.R. Tolkien Reading Order & Checklist"
          text="Track every Middle-earth book from The Silmarillion to History of Middle-earth Vol. 12 and the 2023 Expanded Letters:"
          path="/canon"
        />
      </div>

      <div className="mt-10">
        <CanonExplorer />
      </div>

      <div className="mt-14">
        <LeadMagnetStrip source="canon-archive" />
      </div>
    </div>
  );
}
