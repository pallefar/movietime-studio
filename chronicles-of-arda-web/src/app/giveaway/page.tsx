import type { Metadata } from "next";
import { SITE } from "@/lib/content";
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
    <div className="mx-auto max-w-6xl space-y-10 px-5 py-14">
      <div className="max-w-3xl">
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
          New High-End Collector Draw Every Month · Worldwide Entry · Leaderboard &amp; Milestones
        </div>
        <h1 className="font-serif-display mt-2 text-4xl font-bold leading-tight text-[#F1E9DA] md:text-5xl">
          The Monthly Collector&apos;s Vault Giveaway
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#D0C6B4]">
          Every single month we award a <strong>\$500–\$1,500+ high-end Tolkien Collector Grand Prize</strong> plus{" "}
          <strong>Guaranteed Runner-Up Merch Prizes for the Top 3 on the Ticket Leaderboard</strong>. Boost your odds
          with Official Store Order Multipliers (<strong>+25 to +100 tickets</strong>), subscribe &amp; comment across
          YouTube, TikTok, X, Bluesky, Pinterest &amp; Reddit, keep a daily streak, and earn{" "}
          <strong>+10 tickets for every friend</strong> who joins via your personal link!
        </p>
      </div>

      <GiveawayHub />
    </div>
  );
}
