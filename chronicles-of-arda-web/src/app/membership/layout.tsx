import type { Metadata } from "next";
import { SITE } from "@/lib/content";

export const metadata: Metadata = {
  title: "Chronicles of Arda Fellowship Membership — Early Access & Lore Votes",
  description:
    "Join the Chronicles of Arda Fellowship for early episode premieres, uncut 4K directors' cuts, lore topic voting, and exclusive collector drops.",
  alternates: { canonical: `${SITE.url}/membership` },
  openGraph: {
    title: "Join the Chronicles of Arda Fellowship",
    description: "Early episode access, topic voting, uncut 4K downloads & monthly collector perks.",
    images: [{ url: "/images/plates/ringil.jpg", width: 1376, height: 768, alt: "Chronicles of Arda Membership" }],
  },
  twitter: { card: "summary_large_image", images: ["/images/plates/ringil.jpg"] },
};

export default function MembershipLayout({ children }: { children: React.ReactNode }) {
  return children;
}
