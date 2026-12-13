import type { Metadata } from "next";
import { SITE } from "@/lib/content";
import { StarOfFeanor } from "@/components/TolkienOrnaments";
import { GiveawayHub } from "@/components/GiveawayHub";

export const metadata: Metadata = {
  title: "Monthly High-End Tolkien Collector's Giveaway & Ticket Leaderboard",
  description:
    "Enter the Chronicles of Arda Monthly Collector's Giveaway ($500+ grand prize drawn every month). Earn massive ticket multipliers with Official Store orders, YouTube & social comments, daily streaks, and viral friend referrals!",
  alternates: { canonical: `${SITE.url}/giveaway` },
  openGraph: {
    title: "Monthly High-End Tolkien Collector's Vault Giveaway ($500+ Prize!)",
    description:
      "New collector grand prize every month! Stack tickets via store multipliers, multi-platform quests, daily check-ins & +10 referral bonuses.",
    images: [{ url: "/images/merch_beleriand_deskmat.jpg", width: 1024, height: 1024, alt: "Monthly Collector's Vault Giveaway" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/images/merch_beleriand_deskmat.jpg"],
  },
};

export default function GiveawayPage() {
  return (
    <div className="mx-auto max-w-7xl px-5 pb-14">
      <section className="collection-hero vault-hero">
        <div className="eyebrow reveal-in"><StarOfFeanor /> Monthly giveaway · Worldwide</div>
        <h1 className="font-serif-display reveal-in stagger-1">The Collector&apos;s <em className="font-book">Vault</em></h1>
        <p className="font-book reveal-in stagger-2">
          Enter free for a chance to win this month&apos;s $500–$1,500+ grand prize. The top three ticket holders also win merchandise.
        </p>
        <div className="flex flex-wrap gap-3 reveal-in stagger-3">
          <a className="foil-button gold-button px-5 py-3 text-xs font-bold" href="#prizes">Choose your prize ↓</a>
          <a className="foil-button ghost-button px-5 py-3 text-xs font-bold" href="#leaderboard">Live leaderboard</a>
        </div>
      </section>

      <GiveawayHub />
    </div>
  );
}
