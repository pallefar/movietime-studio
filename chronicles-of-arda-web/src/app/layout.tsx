import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/content";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} — The Silmarillion Illustrated Cinema Series`,
    template: `%s | ${SITE.name}`,
  },
  description:
    "Watch The Silmarillion Illustrated in 15 languages, explore our First Age Tolkien lore wiki, download the free Illustrated Compendium, join the Inner Circle, and shop official Starlight merch.",
  openGraph: {
    title: `${SITE.name} — The Silmarillion Illustrated`,
    description: SITE.tagline,
    images: ["/images/hero_banner.jpg"],
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0B0C10] text-[#F4EFE6] antialiased">
        <header className="sticky top-0 z-40 border-b border-[#252836] bg-[#0B0C10]/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
            <Link href="/" className="flex items-center gap-2.5">
              <img src="/images/crest.jpg" alt="Chronicles of Arda" className="h-8 w-8 rounded-full border border-[#C8A253]/50 object-cover" />
              <span className="font-serif-display text-base font-bold tracking-wide text-[#E8C97A]">
                CHRONICLES OF ARDA
              </span>
            </Link>
            <nav className="hidden items-center gap-6 text-sm text-[#D6D1C6] md:flex">
              <Link href="/#episodes" className="hover:text-[#E8C97A]">Episodes</Link>
              <Link href="/library" className="hover:text-[#E8C97A]">Books &amp; Courses</Link>
              <Link href="/timeline" className="hover:text-[#E8C97A]">Timeline</Link>
              <Link href="/lore/before-sauron-melkor-morgoth" className="hover:text-[#E8C97A]">Lore Wiki</Link>
              <Link href="/free-guide" className="hover:text-[#E8C97A]">Free Guide</Link>
              <Link href="/membership" className="hover:text-[#E8C97A]">Membership</Link>
              <Link href="/shop" className="hover:text-[#E8C97A]">Shop</Link>
            </nav>
            <div className="flex items-center gap-2.5">
              <Link
                href="/members"
                className="rounded-lg border border-[#2C3042] px-3 py-1.5 text-xs font-semibold text-[#F4EFE6] hover:border-[#C8A253]"
              >
                Member Vault
              </Link>
              <Link
                href="/free-guide"
                className="rounded-lg bg-[#C8A253] px-3.5 py-1.5 text-xs font-bold text-[#0B0C10] hover:bg-[#E8C97A]"
              >
                Free Compendium
              </Link>
            </div>
          </div>
        </header>

        <main>{children}</main>

        <footer className="mt-20 border-t border-[#252836] bg-[#08090C] py-12 text-sm text-[#8F8B82]">
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-5 md:flex-row md:items-center">
            <div>
              <div className="font-serif-display text-sm font-bold tracking-wider text-[#E8C97A]">
                CHRONICLES OF ARDA
              </div>
              <p className="mt-1 text-xs">
                Independent illustrated cinema adaptation, lore guides, membership vault &amp; original fantasy apparel.
              </p>
            </div>
            <div className="flex flex-wrap gap-5 text-xs">
              <a href={SITE.youtubeChannel} target="_blank" rel="noreferrer" className="hover:text-[#E8C97A]">YouTube Channel</a>
              <Link href="/free-guide" className="hover:text-[#E8C97A]">Free PDF &amp; Wallpapers</Link>
              <Link href="/membership" className="hover:text-[#E8C97A]">Inner Circle Membership</Link>
              <a href={SITE.shopifyStore} target="_blank" rel="noreferrer" className="hover:text-[#E8C97A]">Shopify Merch Store</a>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
