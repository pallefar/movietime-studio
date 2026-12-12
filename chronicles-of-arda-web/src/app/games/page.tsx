import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/content";
import { GamesArcade } from "@/components/games/GamesArcade";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";

export const metadata: Metadata = {
  title: "Tolkien & Silmarillion Mini-Games — Daily Arda-dle, House Quiz & Loremaster Trial",
  description:
    "Play daily Arda-dle (Tolkien character deduction puzzle), discover which Great House of the First Age you belong to, conquer the 10-question Loremaster Trial, and compose the Music of the Ainur.",
  alternates: { canonical: `${SITE.url}/games` },
  openGraph: {
    title: "Middle-earth Interactive Mini-Games Arcade — Chronicles of Arda",
    description: "Daily Arda-dle puzzle, Great House Personality Quiz, 10-Question Loremaster Trial & Ainulindalë Synth.",
    images: [{ url: "/images/plates/silmarils.jpg", width: 1376, height: 768, alt: "Middle-earth Interactive Mini-Games Arcade" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/images/plates/silmarils.jpg"],
  },
};

export default function GamesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-12 px-5 py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
            Play · Learn · Share Your Score
          </div>
          <h1 className="font-serif-display mt-2 text-4xl font-bold leading-tight text-[#F1E9DA] md:text-5xl">
            Interactive Tolkien Mini-Games &amp; Lore Trials
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#D0C6B4]">
            Test your mastery of <em>The Silmarillion</em>, <em>The Lord of the Rings</em>, and Tolkien&apos;s{" "}
            <em>Letters</em> — then copy your spoiler-free emoji grid and challenge fellow fans!
          </p>
        </div>

        <Link
          href="/universe"
          className="rounded-xl border border-[#C8A15A]/60 bg-[#181511] px-4 py-2.5 text-xs font-bold text-[#E7CA88] transition hover:bg-[#23283A]"
        >
          Study the Interactive Atlas First →
        </Link>
      </div>

      <GamesArcade />

      <LeadMagnetStrip
        source="games-arcade"
        headline="Finished the Trials? Unlock the Free 17-Page Collector's Art Book"
        subheadline="Reward yourself with our widescreen illustrated First Age Art Book PDF, 10 HD wallpapers, and early Part V (Beren & Lúthien) premiere alerts."
      />
    </div>
  );
}
