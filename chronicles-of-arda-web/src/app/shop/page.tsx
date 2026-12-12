import type { Metadata } from "next";
import { MERCH_ITEMS, SITE } from "@/lib/content";
import { ViralShareBar } from "@/components/ViralShareBar";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";
import { DiscountBanner } from "@/components/DiscountBanner";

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
      <DiscountBanner shopifyUrl={SITE.shopifyStore} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-bold tracking-widest text-[#C8A15A]">OFFICIAL SHOPIFY COLLECTION · 13 COLLECTOR PIECES</div>
          <h1 className="font-serif-display mt-2 text-4xl font-bold">Luxury First Age Streetwear, Jewelry &amp; Fine Art</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#9A9080]">
            Heavyweight 480gsm vintage-washed hoodies, mithril-silver engraved tees, gold-foil Silmaril crewnecks, illuminated Beleriand desk mats, gallery framed prints &amp; Starlight pendants. Use code <strong className="text-[#E7CA88]">ARDA15</strong> for 15% off!
          </p>
        </div>
        <a
          href={`${SITE.shopifyStore}/discount/ARDA15`}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl bg-[#C8A15A] px-5 py-3 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
        >
          Shop Store With 15% OFF →
        </a>
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 md:grid-cols-3">
        {MERCH_ITEMS.map((m) => (
          <a
            key={m.title}
            href={m.url}
            target="_blank"
            rel="noreferrer"
            className="group overflow-hidden rounded-2xl border border-[#2C261D] bg-[#110F0C] transition hover:border-[#C8A15A] hover:shadow-[0_10px_32px_rgba(200,161,90,0.12)]"
          >
            <div className="relative aspect-square overflow-hidden bg-[#0E0F14]">
              <img src={m.image} alt={m.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              {m.badge && (
                <span className="absolute left-3 top-3 rounded-full border border-[#C8A15A]/70 bg-[#080706]/85 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#F3D89B] backdrop-blur-sm">
                  {m.badge}
                </span>
              )}
              {m.giveawayBonus && (
                <span className="absolute bottom-3 left-3 rounded-full bg-emerald-950/90 px-2.5 py-1 text-[10px] font-bold text-emerald-300 border border-emerald-500/40 backdrop-blur-sm">
                  🎁 {m.giveawayBonus}
                </span>
              )}
            </div>
            <div className="p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">{m.category}</div>
              <div className="font-serif-display mt-1 text-lg font-bold leading-snug group-hover:text-[#E7CA88]">{m.title}</div>
              <div className="mt-3 flex items-center justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="text-base font-bold text-[#F1E9DA]">{m.price}</span>
                  {m.compareAt && <span className="text-xs text-[#7E7466] line-through">{m.compareAt}</span>}
                  <span className="rounded bg-[#C8A15A]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#E7CA88]">-15% ARDA15</span>
                </div>
                <span className="text-xs font-semibold text-[#E7CA88]">Shop →</span>
              </div>
            </div>
          </a>
        ))}
      </div>

      {/* High-Margin Digital Products (Instant Delivery) */}
      <div className="mt-16 border-t border-[#2C261D] pt-14">
        <div className="text-xs font-bold tracking-widest text-[#C8A15A]">INSTANT DIGITAL DOWNLOADS · WORLDWIDE</div>
        <h2 className="font-serif-display mt-2 text-3xl font-bold">Fine Art Printable Posters &amp; 4K Collector&apos;s Vault</h2>
        <p className="mt-2 max-w-2xl text-sm text-[#9A9080]">
          Zero shipping wait — download museum-grade 300 DPI printable art posters and 4K desktop wallpapers immediately.
        </p>
        <div className="mt-7 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-[#C8A15A]/40 bg-[#110F0C] p-6">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#E7CA88]">300 DPI PRINTABLE BUNDLE · 7 POSTERS</div>
            <h3 className="font-serif-display mt-1.5 text-2xl font-bold">Printable First Age Fine Art Poster Pack</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#D0C6B4]">
              6 full-resolution character art posters (Melkor, Fëanor, Galadriel, Fingolfin, Lúthien, Manwë) plus our panoramic Two Trees print — sized for A2 / 24&times;36&quot; framing at home or any local print shop.
            </p>
            <div className="mt-5 flex items-center justify-between">
              <span className="text-lg font-bold text-[#F1E9DA]">$15 / 59 zł</span>
              <a href={SITE.shopifyStore} target="_blank" rel="noreferrer" className="rounded-xl bg-[#C8A15A] px-4 py-2 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]">
                Get Instant Download →
              </a>
            </div>
          </div>
          <div className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">4K WALLPAPERS + ILLUSTRATED PDF</div>
            <h3 className="font-serif-display mt-1.5 text-2xl font-bold">Ultimate Chronicles of Arda 4K Art Vault</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#D0C6B4]">
              Every cinema still, luxury collector render, and the complete Illustrated First Age Compendium PDF in one instant archive.
            </p>
            <div className="mt-5 flex items-center justify-between">
              <span className="text-lg font-bold text-[#F1E9DA]">$9 / 39 zł</span>
              <a href="/free-guide" className="rounded-xl border border-[#C8A15A]/60 px-4 py-2 text-xs font-bold text-[#E7CA88] hover:bg-[#C8A15A] hover:text-[#080706]">
                Preview Free Sample →
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Recommended Tolkien Reading Shelf (Affiliate Ready) */}
      <div className="mt-16 rounded-2xl border border-[#2C261D] bg-[#0F0D0A] p-7">
        <div className="text-xs font-bold tracking-widest text-[#C8A15A]">ESSENTIAL FIRST AGE READING</div>
        <h2 className="font-serif-display mt-1.5 text-2xl font-bold">Follow Along With the Original Illustrated Hardcovers</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3 text-xs">
          <a href="https://www.amazon.com/s?k=The+Silmarillion+Illustrated+by+J.R.R.+Tolkien" target="_blank" rel="noreferrer" className="rounded-xl border border-[#2C261D] bg-[#110F0C] p-4 hover:border-[#C8A15A]">
            <div className="font-serif-display text-base font-bold text-[#F1E9DA]">The Silmarillion (Author-Illustrated)</div>
            <div className="mt-1 text-[#9A9080]">The foundational First Age chronicle — read alongside Parts I–IX →</div>
          </a>
          <a href="https://www.amazon.com/s?k=The+Children+of+Hurin+Illustrated+Alan+Lee" target="_blank" rel="noreferrer" className="rounded-xl border border-[#2C261D] bg-[#110F0C] p-4 hover:border-[#C8A15A]">
            <div className="font-serif-display text-base font-bold text-[#F1E9DA]">The Children of Húrin</div>
            <div className="mt-1 text-[#9A9080]">The full tragic tale of Túrin Turambar (featured in Part VI) →</div>
          </a>
          <a href="https://www.amazon.com/s?k=Beren+and+Luthien+Tolkien+Alan+Lee" target="_blank" rel="noreferrer" className="rounded-xl border border-[#2C261D] bg-[#110F0C] p-4 hover:border-[#C8A15A]">
            <div className="font-serif-display text-base font-bold text-[#F1E9DA]">Beren and Lúthien</div>
            <div className="mt-1 text-[#9A9080]">The greatest love story of the Elder Days (featured in Part V) →</div>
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
