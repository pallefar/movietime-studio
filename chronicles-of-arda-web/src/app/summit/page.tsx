import type { Metadata } from "next";
import { SITE } from "@/lib/content";
import { SummitHub } from "@/components/SummitHub";

export const metadata: Metadata = {
  title: "The Arda Lore Summit — 3-Day Global Tolkien & Fantasy Creator Festival",
  description:
    "Join 18+ Tolkien lore creators, illustrators, Elvish linguists & podcasters for a free 3-day virtual festival celebrating J.R.R. Tolkien's Legendarium — plus live Monthly Collector's Vault Giveaway!",
  alternates: { canonical: `${SITE.url}/summit` },
  openGraph: {
    title: "The Arda Lore Summit — 3-Day Virtual Tolkien Creator Festival",
    description: "Free 48-hour festival pass + All-Access Pass & 50% Creator Partner Affiliate Program.",
    images: [{ url: "/images/plates/valinor.jpg", width: 1376, height: 768, alt: "The Arda Lore Summit" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/images/plates/valinor.jpg"],
  },
};

export default function SummitPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-10 px-5 py-14">
      <div className="max-w-3xl">
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
          Chronicles of Arda Presents · Global Online Festival &amp; Creator Collaboration
        </div>
        <h1 className="font-serif-display mt-2 text-4xl font-bold leading-tight text-[#F1E9DA] md:text-5xl">
          The Arda Lore Summit
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#D0C6B4]">
          Three unforgettable days uniting <strong>18+ Tolkien YouTubers, podcasters, illustrators, linguists, and
          worldbuilders</strong> to explore the entire Legendarium — from the <em>Music of the Ainur</em> to the{" "}
          <em>Letters of J.R.R. Tolkien</em> — culminating in our live Monthly High-End Collector&apos;s Giveaway draw!
        </p>
      </div>

      <SummitHub />
    </div>
  );
}
