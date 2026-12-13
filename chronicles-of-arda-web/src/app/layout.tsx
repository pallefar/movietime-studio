import type { Metadata } from "next";
import Link from "next/link";
import { Cinzel, Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import { SITE } from "@/lib/content";
import { GlobalSearchModal } from "@/components/GlobalSearchModal";
import { NavLinks } from "@/components/NavLinks";
import { AmbientHarpToggle } from "@/components/AmbientHarpToggle";
import { TrafficAttributionTracker } from "@/components/TrafficAttributionTracker";
import { FiligreeDivider, StarOfFeanor } from "@/components/TolkienOrnaments";
import "./globals.css";

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-cinzel",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-garamond",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  alternates: {
    canonical: "./",
  },
  title: {
    default: `${SITE.name} — An Illuminated Journey Through J.R.R. Tolkien's Universe`,
    template: `%s | ${SITE.name}`,
  },
  description:
    "Walk through the Six Ages of Arda: interactive cartographer's Atlas, Royal Bloodlines, Music of the Ainur, 8-Language Academy (Quenya, Sindarin, Khuzdul), all 26 Tolkien books, 25 Letters & The Silmarillion Illustrated (Parts I–IV Live, Part V Beren & Lúthien Next).",
  keywords: [
    "The Silmarillion Illustrated",
    "Chronicles of Arda",
    "Tolkien Lore",
    "Beren and Luthien",
    "Morgoth",
    "First Age Middle-earth",
    "Quenya Sindarin Academy",
    "Interactive Middle-earth Map",
  ],
  authors: [{ name: SITE.name, url: SITE.url }],
  creator: SITE.name,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    title: `${SITE.name} — An Illuminated Journey Through Tolkien's Universe`,
    description: SITE.tagline,
    images: [
      {
        url: "/images/hero_banner.jpg",
        width: 1280,
        height: 720,
        alt: "Chronicles of Arda — Illuminated Tolkien Legendarium & Cinema",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} — Illuminated Tolkien Universe`,
    description: SITE.tagline,
    images: ["/images/hero_banner.jpg"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const orgLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: SITE.name,
        url: SITE.url,
        description: SITE.tagline,
        potentialAction: {
          "@type": "SearchAction",
          target: `${SITE.url}/lore?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Organization",
        name: SITE.name,
        url: SITE.url,
        logo: `${SITE.url}/images/hero_banner.jpg`,
        sameAs: [
          SITE.youtubeChannel,
          SITE.shopifyStore,
          "https://www.instagram.com/chroniclesofardatv/",
          "https://www.facebook.com/ChroniclesOfArdaTV/",
          "https://www.tiktok.com/@chroniclesofardatv",
          "https://x.com/ChroniclesArda",
          "https://bsky.app/profile/chroniclesofardatv.bsky.social",
          "https://www.pinterest.com/chroniclesofardatv/",
          "https://www.reddit.com/r/ChroniclesOfArdaTV/",
        ],
      },
    ],
  };

  return (
    <html lang="en" className={`${cinzel.variable} ${cormorant.variable} ${jakarta.variable}`}>
      <head>
        <meta name="theme-color" content="#080706" />
        <link rel="preconnect" href="https://www.youtube.com" />
        <link rel="preconnect" href="https://i.ytimg.com" />
        <link rel="dns-prefetch" href="https://shop.chroniclesofarda.com" />
      </head>
      <body className="min-h-screen bg-[#080706] text-[#F1E9DA] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#C8A15A] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-[#080706]"
        >
          Skip to main content
        </a>
        <TrafficAttributionTracker />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd) }} />

        <header className="sticky top-0 z-40 border-b border-[#2C261D]/90 bg-[#080706]/88 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <Link href="/" className="group flex shrink-0 items-center gap-2">
              <div className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#C8A15A]/55 bg-[#12100C] text-[#E7CA88] transition group-hover:border-[#E7CA88]">
                <StarOfFeanor className="h-4 w-4" />
              </div>
              <div className="leading-none">
                <span className="font-serif-display block text-[13px] font-semibold tracking-[0.14em] text-[#E7CA88] xl:text-sm">
                  CHRONICLES OF ARDA
                </span>
                <span className="font-book hidden text-[10px] italic tracking-wider text-[#9A9080] 2xl:block">
                  Illuminated Legendarium &amp; Cinema
                </span>
              </div>
            </Link>

            <NavLinks />

            <div className="flex shrink-0 items-center gap-1.5">
              <AmbientHarpToggle />
              <GlobalSearchModal />
              <Link
                href="/free-guide"
                className="whitespace-nowrap rounded-sm border border-[#C8A15A]/75 bg-[#C8A15A]/12 px-3 py-1.5 font-serif-display text-[10px] font-semibold uppercase tracking-[0.12em] text-[#F1E9DA] transition hover:bg-[#C8A15A] hover:text-[#080706]"
              >
                Art Book
              </Link>
            </div>
          </div>

          <NavLinks mobile />
        </header>

        <main id="main-content">{children}</main>

        <footer className="mt-24 border-t border-[#2C261D] bg-[#050504] pb-14 pt-16 text-sm text-[#9A9080]">
          <div className="mx-auto max-w-6xl px-5">
            <FiligreeDivider label="Elen síla lúmenn' omentielvo" className="mb-12" />

            <div className="grid gap-10 md:grid-cols-4">
              <div>
                <div className="font-serif-display text-sm font-semibold tracking-[0.2em] text-[#E7CA88]">
                  CHRONICLES OF ARDA
                </div>
                <p className="font-book mt-3 text-base italic leading-relaxed text-[#B6AC9A]">
                  &ldquo;A star shines on the hour of our meeting.&rdquo;
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#8A8070]">
                  An independent illuminated chronicle of J.R.R. Tolkien&apos;s Legendarium: cinema in 15 languages,
                  hand-drawn cartography, all 26 books, 25 Letters, and 8 Middle-earth tongues.
                </p>
              </div>

              <div>
                <div className="font-serif-display text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8CEBC]">
                  The Great Journey
                </div>
                <ul className="mt-4 space-y-2.5 text-xs">
                  <li><Link href="/universe" className="transition hover:text-[#E7CA88]">Interactive Atlas, Ages &amp; Bloodlines</Link></li>
                  <li><Link href="/languages" className="transition hover:text-[#E7CA88]">Lingua Arda · 8-Language Academy</Link></li>
                  <li><Link href="/canon" className="transition hover:text-[#E7CA88]">All 26 Tolkien Books &amp; Reading Order</Link></li>
                  <li><Link href="/letters" className="transition hover:text-[#E7CA88]">Letters of J.R.R. Tolkien (2023)</Link></li>
                  <li><Link href="/games" className="transition hover:text-[#E7CA88]">Daily Arda-dle &amp; House Trials</Link></li>
                </ul>
              </div>

              <div>
                <div className="font-serif-display text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8CEBC]">
                  Lore Archives
                </div>
                <ul className="mt-4 space-y-2.5 text-xs">
                  <li><Link href="/lore" className="transition hover:text-[#E7CA88]">Complete 16-Guide Encyclopedia</Link></li>
                  <li><Link href="/lore/before-sauron-melkor-morgoth" className="transition hover:text-[#E7CA88]">Before Sauron: Melkor (Morgoth)</Link></li>
                  <li><Link href="/lore/gandalf-true-origin-olorin" className="transition hover:text-[#E7CA88]">Gandalf&apos;s Origin as Olórin</Link></li>
                  <li><Link href="/lore/galadriel-8000-year-history" className="transition hover:text-[#E7CA88]">Galadriel&apos;s 8,000-Year Chronicle</Link></li>
                  <li><Link href="/lore/downfall-of-numenor-akallabeth" className="transition hover:text-[#E7CA88]">The Downfall of Númenor</Link></li>
                </ul>
              </div>

              <div>
                <div className="font-serif-display text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8CEBC]">
                  Fellowship &amp; Treasury
                </div>
                <ul className="mt-4 space-y-2.5 text-xs">
                  <li><a href={SITE.youtubeSubscribe} target="_blank" rel="noreferrer" className="transition hover:text-[#E7CA88]">YouTube · @ChroniclesOfArdaTV</a></li>
                  <li><Link href="/giveaway" className="font-medium text-[#E7CA88] transition hover:underline">Monthly High-End Collector Giveaway</Link></li>
                  <li><Link href="/summit" className="font-medium text-[#E7CA88] transition hover:underline">The Arda Lore Summit (Creator Festival)</Link></li>
                  <li><Link href="/free-guide" className="transition hover:text-[#E7CA88]">Free 17-Page Collector&apos;s Art Book</Link></li>
                  <li><Link href="/membership" className="transition hover:text-[#E7CA88]">Inner Circle &amp; Member Vault</Link></li>
                  <li><a href={SITE.shopifyStore} target="_blank" rel="noreferrer" className="transition hover:text-[#E7CA88]">Official Shop (shop.chroniclesofarda.com)</a></li>
                  <li className="pt-1 text-[11px] text-[#B6AC9A]">
                    <a href="https://www.instagram.com/chroniclesofardatv/" target="_blank" rel="noreferrer" className="hover:text-[#E7CA88]">IG</a> ·{" "}
                    <a href="https://www.facebook.com/ChroniclesOfArdaTV/" target="_blank" rel="noreferrer" className="hover:text-[#E7CA88]">FB</a> ·{" "}
                    <a href="https://www.tiktok.com/@chroniclesofardatv" target="_blank" rel="noreferrer" className="hover:text-[#E7CA88]">TikTok</a> ·{" "}
                    <a href="https://x.com/ChroniclesArda" target="_blank" rel="noreferrer" className="hover:text-[#E7CA88]">X</a> ·{" "}
                    <a href="https://bsky.app/profile/chroniclesofardatv.bsky.social" target="_blank" rel="noreferrer" className="hover:text-[#E7CA88]">Bluesky</a> ·{" "}
                    <a href="https://www.pinterest.com/chroniclesofardatv/" target="_blank" rel="noreferrer" className="hover:text-[#E7CA88]">Pinterest</a> ·{" "}
                    <a href="https://www.reddit.com/r/ChroniclesOfArdaTV/" target="_blank" rel="noreferrer" className="hover:text-[#E7CA88]">Reddit</a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[#1E1A14] pt-6 text-[11px] text-[#6F675A]">
              <span>
                Independent scholarly lore commentary, educational interactive tools &amp; illustrated cinema inspired by
                the literary works of J.R.R. Tolkien.
              </span>
              <span>Contact: hello@chroniclesofarda.com</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
