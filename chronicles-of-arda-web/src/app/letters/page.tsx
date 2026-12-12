import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/content";
import { LettersExplorer } from "@/components/LettersExplorer";
import { ViralShareBar } from "@/components/ViralShareBar";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";

export const metadata: Metadata = {
  title: "The Letters of J.R.R. Tolkien (1981 & 2023 Expanded) Interactive Guide",
  description:
    "Explore J.R.R. Tolkien's most essential letters — including Letter #131, #153, #156 (Gandalf), #183 (Sauron vs Morgoth), #211 (Balrogs), and #246 (What if Gandalf took the Ring?) — updated for the 2023 Revised & Expanded Edition.",
  alternates: { canonical: `${SITE.url}/letters` },
  openGraph: {
    title: "The Letters of J.R.R. Tolkien — Interactive Lore & Commentary Guide",
    description: "Tolkien answering the deepest questions about Middle-earth in his own voice.",
    images: [{ url: "/images/plates/timeless_halls.jpg", width: 1376, height: 768, alt: "The Letters of J.R.R. Tolkien" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/images/plates/timeless_halls.jpg"],
  },
};

export default function LettersPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
            Primary Source Commentary · 1981 &amp; 2023 Expanded Edition
          </div>
          <h1 className="font-serif-display mt-2 text-4xl font-bold leading-tight text-[#F1E9DA] md:text-5xl">
            The Letters of J.R.R. Tolkien — Interactive Lore Archive
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#D0C6B4]">
            Original analytical summaries and key takeaways from Tolkien&apos;s landmark letters — where the author
            directly settles debates on Gandalf&apos;s resurrection, Balrogs, Tom Bombadil, Sauron vs. Morgoth, and what
            would happen if Gandalf claimed the One Ring.
          </p>
        </div>

        <Link
          href="/canon"
          className="rounded-xl border border-[#C8A15A]/60 bg-[#181511] px-4 py-2.5 text-xs font-bold text-[#E7CA88] transition hover:bg-[#23283A]"
        >
          ← Back to All 26 Tolkien Books
        </Link>
      </div>

      <div className="mt-6">
        <ViralShareBar
          title="The Letters of J.R.R. Tolkien — Interactive Lore Guide"
          text="Explore Tolkien's own answers on Gandalf, Morgoth vs. Sauron, Balrogs, and Letter #131 (2023 Expanded):"
          path="/letters"
        />
      </div>

      <div className="mt-10">
        <LettersExplorer />
      </div>

      <div className="mt-14">
        <LeadMagnetStrip source="letters-archive" />
      </div>
    </div>
  );
}
