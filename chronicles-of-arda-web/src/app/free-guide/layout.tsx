import type { Metadata } from "next";
import { SITE } from "@/lib/content";

export const metadata: Metadata = {
  title: "Free First Age Illuminated Art Book & 4K Wallpapers Pack",
  description:
    "Download the free Chronicles of Arda First Age Illuminated Art Book PDF (Collector's Edition) and 4K Middle-earth cinema wallpaper pack.",
  alternates: { canonical: `${SITE.url}/free-guide` },
  openGraph: {
    title: "Free First Age Illuminated Art Book & 4K Wallpapers | Chronicles of Arda",
    description: "Instant free download: Collector's Edition First Age Art Book PDF + 4K cinema wallpapers.",
    images: [{ url: "/images/plates/vingilot.jpg", width: 1376, height: 768, alt: "Free First Age Art Book" }],
  },
  twitter: { card: "summary_large_image", images: ["/images/plates/vingilot.jpg"] },
};

export default function FreeGuideLayout({ children }: { children: React.ReactNode }) {
  return children;
}
