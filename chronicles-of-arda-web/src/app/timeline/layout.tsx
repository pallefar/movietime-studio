import type { Metadata } from "next";
import { SITE } from "@/lib/content";

export const metadata: Metadata = {
  title: "First Age Timeline & Character Dossiers",
  description:
    "Trace every turning point of J.R.R. Tolkien's Elder Days in exact watch order, and explore dossiers of the Valar, Noldor, Sindar, and Forces of Shadow.",
  alternates: { canonical: `${SITE.url}/timeline` },
  openGraph: {
    title: "First Age Timeline & Character Dossiers | Chronicles of Arda",
    description: "Chronological archive of Tolkien's Elder Days and the Great Houses of Arda.",
    images: [{ url: "/images/plates/helcaraxe.jpg", width: 1376, height: 768, alt: "First Age Timeline" }],
  },
  twitter: { card: "summary_large_image", images: ["/images/plates/helcaraxe.jpg"] },
};

export default function TimelineLayout({ children }: { children: React.ReactNode }) {
  return children;
}
