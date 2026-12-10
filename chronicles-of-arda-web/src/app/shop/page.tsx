import type { Metadata } from "next";
import { MERCH_ITEMS, SITE } from "@/lib/content";
import { ViralShareBar } from "@/components/ViralShareBar";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";

export const metadata: Metadata = {
  title: "Official Starlight Merch, Hoodies, Pendants & Printable Fine Art",
  description:
    "Shop official Chronicles of Arda illustrated apparel, Starlight Crest engraved pendants, Two Trees panoramic desk mats, 15oz collector's mugs, and 300 DPI printable art posters.",
  alternates: { canonical: `${SITE.url}/shop` },
};

export default function ShopPage() {
  const catalogLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Chronicles of Arda Official Collection",
    itemListElement: MERCH_ITEMS.map((m, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Product",
        name: m.title,
        image: `${SITE.url}${m.image}`,
        offers: {
          "@type": "Offer",
          price: m.price.replace(/[^0-9.]/g, ""),
          priceCurrency: "USD",
          availability: "https://schema.org/InStock",
          url: m.url,
        },
      },
    })),
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(catalogLd) }} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-bold tracking-widest text-[#C8A253]">OFFICIAL SHOPIFY COLLECTION</div>
          <h1 className="font-serif-display mt-2 text-4xl font-bold">Apparel, Starlight Jewelry &amp; Desk Art</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#A6A298]">
            Original illustrated character apparel (Art-Only &amp; Tagline editions), engraved Starlight Crest necklaces with keepsake boxes, panoramic Two Trees desk mats, and collector&apos;s mugs.
          </p>
        </div>
        <a
          href={SITE.shopifyStore}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl bg-[#C8A253] px-5 py-3 text-xs font-bold text-[#0B0C10] hover:bg-[#E8C97A]"
        >
          Open Full Shopify Store →
        </a>
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 md:grid-cols-3">
        {MERCH_ITEMS.map((m) => (
          <a
            key={m.title}
            href={m.url}
            target="_blank"
            rel="noreferrer"
            className="group overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B] hover:border-[#C8A253]"
          >
            <div className="aspect-square overflow-hidden bg-[#0E0F14]">
              <img src={m.image} alt={m.title} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
            </div>
            <div className="p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A253]">{m.category}</div>
              <div className="font-serif-display mt-1 text-lg font-bold group-hover:text-[#E8C97A]">{m.title}</div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm font-bold text-[#F4EFE6]">{m.price}</span>
                <span className="text-xs font-semibold text-[#E8C97A]">Shop Now →</span>
              </div>
            </div>
          </a>
        ))}
      </div>

      {/* High-Margin Digital Products (Instant Delivery) */}
      <div className="mt-16 border-t border-[#252836] pt-14">
        <div className="text-xs font-bold tracking-widest text-[#C8A253]">INSTANT DIGITAL DOWNLOADS · WORLDWIDE</div>
        <h2 className="font-serif-display mt-2 text-3xl font-bold">Fine Art Printable Posters &amp; 4K Collector&apos;s Vault</h2>
        <p className="mt-2 max-w-2xl text-sm text-[#A6A298]">
          Zero shipping wait — download museum-grade 300 DPI printable art posters and 4K desktop wallpapers immediately.
        </p>
        <div className="mt-7 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[#C8A253]/40 bg-[#12141B] p-6">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#E8C97A]">300 DPI PRINTABLE BUNDLE · 7 POSTERS</div>
            <h3 className="font-serif-display mt-1.5 text-2xl font-bold">Printable First Age Fine Art Poster Pack</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#CFCAC0]">
              6 full-resolution character art posters (Melkor, Fëanor, Galadriel, Fingolfin, Lúthien, Manwë) plus our panoramic Two Trees print — sized for A2 / 24&times;36&quot; framing at home or any local print shop.
            </p>
            <div className="mt-5 flex items-center justify-between">
              <span className="text-lg font-bold text-[#F4EFE6]">$15 / 59 zł</span>
              <a href={SITE.shopifyStore} target="_blank" rel="noreferrer" className="rounded-xl bg-[#C8A253] px-4 py-2 text-xs font-bold text-[#0B0C10] hover:bg-[#E8C97A]">
                Get Instant Download →
              </a>
            </div>
          </div>
          <div className="rounded-2xl border border-[#252836] bg-[#12141B] p-6">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A253]">4K WALLPAPERS + ILLUSTRATED PDF</div>
            <h3 className="font-serif-display mt-1.5 text-2xl font-bold">Ultimate Chronicles of Arda 4K Art Vault</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#CFCAC0]">
              Every cinema still, luxury collector render, and the complete Illustrated First Age Compendium PDF in one instant archive.
            </p>
            <div className="mt-5 flex items-center justify-between">
              <span className="text-lg font-bold text-[#F4EFE6]">$9 / 39 zł</span>
              <a href="/free-guide" className="rounded-xl border border-[#C8A253]/60 px-4 py-2 text-xs font-bold text-[#E8C97A] hover:bg-[#C8A253] hover:text-[#0B0C10]">
                Preview Free Sample →
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Recommended Tolkien Reading Shelf (Affiliate Ready) */}
      <div className="mt-16 rounded-2xl border border-[#252836] bg-[#101219] p-7">
        <div className="text-xs font-bold tracking-widest text-[#C8A253]">ESSENTIAL FIRST AGE READING</div>
        <h2 className="font-serif-display mt-1.5 text-2xl font-bold">Follow Along With the Original Illustrated Hardcovers</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3 text-xs">
          <a href="https://www.amazon.com/s?k=The+Silmarillion+Illustrated+by+J.R.R.+Tolkien" target="_blank" rel="noreferrer" className="rounded-xl border border-[#252836] bg-[#12141B] p-4 hover:border-[#C8A253]">
            <div className="font-serif-display text-base font-bold text-[#F4EFE6]">The Silmarillion (Author-Illustrated)</div>
            <div className="mt-1 text-[#A6A298]">The foundational First Age chronicle — read alongside Parts I–IX →</div>
          </a>
          <a href="https://www.amazon.com/s?k=The+Children+of+Hurin+Illustrated+Alan+Lee" target="_blank" rel="noreferrer" className="rounded-xl border border-[#252836] bg-[#12141B] p-4 hover:border-[#C8A253]">
            <div className="font-serif-display text-base font-bold text-[#F4EFE6]">The Children of Húrin</div>
            <div className="mt-1 text-[#A6A298]">The full tragic tale of Túrin Turambar (featured in Part VI) →</div>
          </a>
          <a href="https://www.amazon.com/s?k=Beren+and+Luthien+Tolkien+Alan+Lee" target="_blank" rel="noreferrer" className="rounded-xl border border-[#252836] bg-[#12141B] p-4 hover:border-[#C8A253]">
            <div className="font-serif-display text-base font-bold text-[#F4EFE6]">Beren and Lúthien</div>
            <div className="mt-1 text-[#A6A298]">The greatest love story of the Elder Days (featured in Part V) →</div>
          </a>
        </div>
      </div>

      <div className="mt-12 space-y-6">
        <ViralShareBar
          title="Chronicles of Arda — Official Starlight Apparel, Pendants & Fine Art"
          text="Obsidian & antique gold illustrated First Age hoodies, Starlight Crest necklaces, and Two Trees desk mats:"
          path="/shop"
        />
        <LeadMagnetStrip source="shop-page" showMerchPill={false} />
      </div>
    </div>
  );
}
