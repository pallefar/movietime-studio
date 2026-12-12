import type { Metadata } from "next";
import { SITE } from "@/lib/content";

export const metadata: Metadata = {
  title: "Tolkien Video Library, Illustrated Series & Lore Academy",
  description:
    "Browse The Silmarillion Illustrated Series by book and theme, 3-hour Ambient Sleep Marathons, character documentaries, and Tolkien lore courses.",
  alternates: { canonical: `${SITE.url}/library` },
  openGraph: {
    title: "Tolkien Video Library & Illustrated Series | Chronicles of Arda",
    description: "Watch The Silmarillion Illustrated Series, Sleep Marathons & deep lore documentaries.",
    images: [{ url: "/images/sleep_marathon.jpg", width: 1280, height: 720, alt: "Chronicles of Arda Video Library" }],
  },
  twitter: { card: "summary_large_image", images: ["/images/sleep_marathon.jpg"] },
};

export default function LibraryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
