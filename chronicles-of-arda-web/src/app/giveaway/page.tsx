import type { Metadata } from "next";
import { SITE } from "@/lib/content";
import { GiveawayHub } from "@/components/GiveawayHub";

export const metadata: Metadata = {
  title: "1,000-Subscriber Starlight Merch & Art Book Giveaway",
  description:
    "Enter the official Chronicles of Arda 1,000-Subscriber Giveaway to win an illustrated First Age Heavyweight Hoodie, Engraved Starlight Crest Necklace, or Two Trees Desk Mat — plus instant FREE download of our 17-Page Collector's Art Book!",
  alternates: { canonical: `${SITE.url}/giveaway` },
  openGraph: {
    title: "Win Official Chronicles of Arda Hoodies & Starlight Jewelry (1K Giveaway!)",
    description:
      "Free worldwide entry + guaranteed instant 17-Page First Age Art Book PDF for every entrant!",
    images: [
      "/api/og?title=1%2C000-Sub%20Starlight%20Giveaway&subtitle=Win%20Official%20Hoodies%20%26%20Jewelry%20%C2%B7%20Free%2017-Page%20Art%20Book%20for%20All",
    ],
  },
};

export default function GiveawayPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-10 px-5 py-14">
      <div className="max-w-3xl">
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A253]">
          Official Community Milestone Celebration · Free Worldwide Entry
        </div>
        <h1 className="font-serif-display mt-2 text-4xl font-bold leading-tight text-[#F4EFE6] md:text-5xl">
          The 1,000-Subscriber Starlight Collector&apos;s Giveaway
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#CFCAC0]">
          To celebrate our journey to <strong>1,000 subscribers on @ChroniclesOfArdaTV</strong>, we are giving away
          official illustrated apparel, engraved Starlight Crest jewelry, and Two Trees desk art shipped free worldwide
          — and <strong>every entrant instantly unlocks our 17-Page Illustrated Art Book PDF!</strong>
        </p>
      </div>

      <GiveawayHub />
    </div>
  );
}
