import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/content";
import { GlobalSearchModal } from "@/components/GlobalSearchModal";
import { FloatingVaultBar } from "@/components/FloatingVaultBar";
import { NavLinks } from "@/components/NavLinks";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} — Interactive Tolkien Universe, All 26 Books, Letters & Illustrated Cinema`,
    template: `%s | ${SITE.name}`,
  },
  description:
    "Explore J.R.R. Tolkien's entire universe from start to finish: interactive Atlas of Arda, Royal Bloodlines, Music of the Ainur synth, all 26 Middle-earth books, the 2023 Expanded Letters, daily Arda-dle mini-games, and The Silmarillion Illustrated in 15 languages.",
  openGraph: {
    title: `${SITE.name} — Interactive Tolkien Universe & Illustrated Cinema`,
    description: SITE.tagline,
    images: ["/api/og?title=Chronicles%20of%20Arda&subtitle=Interactive%20Tolkien%20Universe%20%C2%B7%2026%20Books%20%C2%B7%20Letters%20%C2%B7%20Mini-Games", "/images/hero_banner.jpg"],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} — Interactive Tolkien Universe`,
    description: SITE.tagline,
    images: ["/api/og?title=Chronicles%20of%20Arda&subtitle=Interactive%20Tolkien%20Universe%20%C2%B7%2026%20Books%20%C2%B7%20Letters%20%C2%B7%20Mini-Games"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const orgLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE.name,
    url: SITE.url,
    description: SITE.tagline,
    sameAs: [SITE.youtubeChannel, SITE.shopifyStore],
  };

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0B0C10] text-[#F4EFE6] antialiased">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd) }} />

        <header className="sticky top-0 z-40 border-b border-[#252836] bg-[#0B0C10]/92 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
            <Link href="/" className="flex shrink-0 items-center gap-2.5">
              <img
                src="/images/crest.jpg"
                alt="Chronicles of Arda"
                className="h-8 w-8 rounded-full border border-[#C8A253]/60 object-cover"
              />
              <span className="font-serif-display text-sm font-bold tracking-wider text-[#E8C97A] sm:text-base">
                CHRONICLES OF ARDA
              </span>
            </Link>

            <NavLinks />

            <div className="flex shrink-0 items-center gap-2">
              <GlobalSearchModal />
              <Link
                href="/members"
                className="hidden rounded-lg border border-[#2C3042] px-3 py-1.5 text-xs font-semibold text-[#F4EFE6] transition hover:border-[#C8A253] sm:inline-block"
              >
                Vault
              </Link>
              <Link
                href="/free-guide"
                className="rounded-lg bg-[#C8A253] px-3 py-1.5 text-xs font-bold text-[#0B0C10] transition hover:bg-[#E8C97A]"
              >
                Free Art Book
              </Link>
            </div>
          </div>

          <NavLinks mobile />
        </header>

        <main>{children}</main>
        <FloatingVaultBar />

        <footer className="mt-20 border-t border-[#252836] bg-[#08090C] py-14 text-sm text-[#8F8B82]">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 md:grid-cols-4">
            <div className="md:col-span-1">
              <div className="font-serif-display text-sm font-bold tracking-wider text-[#E8C97A]">
                CHRONICLES OF ARDA
              </div>
              <p className="mt-2 text-xs leading-relaxed">
                The interactive hub for J.R.R. Tolkien&apos;s universe: illustrated Silmarillion cinema in 15 languages,
                all 26 books &amp; Letters, interactive Atlas, daily mini-games, Inner Circle membership &amp; official
                Starlight merch.
              </p>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#D6D1C6]">Interactive Universe</div>
              <ul className="mt-3 space-y-2 text-xs">
                <li><Link href="/universe" className="hover:text-[#E8C97A]">Atlas, Ages, Bloodlines &amp; Synth</Link></li>
                <li><Link href="/languages" className="hover:text-[#E8C97A]">Learn All 8 Tolkien Languages</Link></li>
                <li><Link href="/canon" className="hover:text-[#E8C97A]">All 26 Tolkien Books &amp; Reading Order</Link></li>
                <li><Link href="/letters" className="hover:text-[#E8C97A]">Letters of J.R.R. Tolkien (2023)</Link></li>
                <li><Link href="/games" className="hover:text-[#E8C97A]">Daily Arda-dle &amp; House Quiz</Link></li>
                <li><Link href="/timeline" className="hover:text-[#E8C97A]">First Age Watch Order</Link></li>
              </ul>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#D6D1C6]">Top Lore Guides</div>
              <ul className="mt-3 space-y-2 text-xs">
                <li><Link href="/lore/before-sauron-melkor-morgoth" className="hover:text-[#E8C97A]">Before Sauron: Morgoth Explained</Link></li>
                <li><Link href="/lore/gandalf-true-origin-olorin" className="hover:text-[#E8C97A]">Gandalf&apos;s True Origin (Olórin)</Link></li>
                <li><Link href="/lore/galadriel-8000-year-history" className="hover:text-[#E8C97A]">Galadriel&apos;s 8,000-Year History</Link></li>
                <li><Link href="/lore/balrogs-fallen-angels-explained" className="hover:text-[#E8C97A]">Balrogs: Fallen Angels of Fire</Link></li>
                <li><Link href="/lore/downfall-of-numenor-akallabeth" className="hover:text-[#E8C97A]">The Downfall of Númenor</Link></li>
              </ul>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#D6D1C6]">Watch, Collect &amp; Join</div>
              <ul className="mt-3 space-y-2 text-xs">
                <li><a href={SITE.youtubeSubscribe} target="_blank" rel="noreferrer" className="hover:text-[#E8C97A]">Subscribe on YouTube (@ChroniclesOfArdaTV)</a></li>
                <li><Link href="/giveaway" className="font-semibold text-[#E8C97A] hover:underline">🎁 1,000-Sub Merch Giveaway</Link></li>
                <li><Link href="/free-guide" className="hover:text-[#E8C97A]">Free 17-Page Collector&apos;s Art Book PDF</Link></li>
                <li><Link href="/membership" className="hover:text-[#E8C97A]">Inner Circle Membership &amp; Vault</Link></li>
                <li><Link href="/library" className="hover:text-[#E8C97A]">Courses &amp; Theme Collections</Link></li>
                <li><a href={SITE.shopifyStore} target="_blank" rel="noreferrer" className="hover:text-[#E8C97A]">Official Starlight Merch Store</a></li>
              </ul>
            </div>
          </div>

          <div className="mx-auto mt-10 max-w-6xl border-t border-[#181B24] px-5 pt-6 text-[11px] text-[#6E6B63]">
            Independent scholarly lore commentary, educational interactive tools &amp; illustrated cinema inspired by the
            literary works of J.R.R. Tolkien. All original summaries &amp; visualizations © Chronicles of Arda.
          </div>
        </footer>
      </body>
    </html>
  );
}
