import type { Metadata } from "next";
import { MERCH_ITEMS, SITE } from "@/lib/content";
import { ViralShareBar } from "@/components/ViralShareBar";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";
import { DiscountBanner } from "@/components/DiscountBanner";
import { StarOfFeanor } from "@/components/TolkienOrnaments";
import { SpotlightCard } from "@/components/SpotlightCard";
import { ShopCatalogClient } from "@/components/ShopCatalogClient";

export const metadata: Metadata = {
  title: "Official Starlight Merch, Hoodies, Pendants & Printable Fine Art",
  description:
    "Shop official Chronicles of Arda illustrated apparel, Starlight Crest engraved pendants, Two Trees panoramic desk mats, 15oz collector's mugs, and 300 DPI printable art posters. Auto-applied 15% off with ARDA15.",
  alternates: { canonical: `${SITE.url}/shop` },
};

export default function ShopPage() {
  const catalogLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Chronicles of Arda Official Collection",
    numberOfItems: MERCH_ITEMS.length,
    itemListElement: MERCH_ITEMS.map((m, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Product",
        name: m.title,
        category: m.category,
        brand: { "@type": "Brand", name: "Chronicles of Arda" },
        sku: `ARDA-${String(i + 1).padStart(3, "0")}`,
        image: `${SITE.url}${m.image}`,
        offers: {
          "@type": "Offer",
          price: m.price.replace(/[^0-9.]/g, ""),
          priceCurrency: "USD",
          availability: "https://schema.org/InStock",
          url: m.url,
          hasMerchantReturnPolicy: {
            "@type": "MerchantReturnPolicy",
            applicableCountry: ["US", "PL", "DE", "GB", "CA", "AU"],
            returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
            merchantReturnDays: 30,
          },
        },
      },
    })),
  };

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "How does the ARDA15 15% discount & Monthly Giveaway tickets stack?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Every Shopify link automatically applies code ARDA15 at checkout for 15% off storewide, and every completed order unlocks +25 to +100 verified entries in our monthly $500+ Tolkien Collector's Vault Giveaway.",
        },
      },
      {
        "@type": "Question",
        name: "Where do Chronicles of Arda orders ship from?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Orders are produced and fulfilled regionally from US, EU (including Poland & Germany), and UK studios for fast 4–8 business day tracked delivery with a 30-day quality replacement guarantee.",
        },
      },
    ],
  };

  return (
    <div className="mx-auto max-w-7xl px-5 pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(catalogLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <section className="collection-hero treasury-hero">
        <div className="eyebrow reveal-in"><StarOfFeanor /> Official collection · {MERCH_ITEMS.length} pieces</div>
        <h1 className="font-serif-display reveal-in stagger-1">The Artisan&apos;s <em className="font-book">Treasury</em></h1>
        <p className="font-book reveal-in stagger-2">
          First Age streetwear, Starlight pendants and fine art inspired by the Elder Days.
        </p>
        <div className="flex flex-wrap gap-3 reveal-in stagger-3">
          <a href="#collection" className="foil-button gold-button px-5 py-3 text-xs font-bold">Explore the collection ↓</a>
          <a
            href={`${SITE.shopifyStore}/discount/ARDA15?utm_source=chronicles_web&utm_medium=shop_hero&utm_campaign=arda15_launch`}
            target="_blank"
            rel="noreferrer"
            className="foil-button ghost-button px-5 py-3 text-xs font-bold"
          >
            Shop with 15% off ↗
          </a>
        </div>
      </section>
      <DiscountBanner shopifyUrl={SITE.shopifyStore} />

      <ShopCatalogClient items={MERCH_ITEMS} shopifyStore={SITE.shopifyStore} />

      {/* High-Margin Digital Products (Instant Delivery) */}
      <div className="mt-16 border-t border-[#2C261D] pt-14">
        <div className="text-xs font-bold tracking-widest text-[#C8A15A]">INSTANT DIGITAL DOWNLOADS · WORLDWIDE</div>
        <h2 className="font-serif-display mt-2 text-3xl font-bold">Fine Art Printable Posters &amp; 4K Collector&apos;s Vault</h2>
        <p className="mt-2 max-w-2xl text-sm text-[#9A9080]">
          Zero shipping wait — download museum-grade 300 DPI printable art posters and 4K desktop wallpapers immediately.
        </p>
        <div className="mt-7 grid gap-6 md:grid-cols-2">
          <SpotlightCard sheen className="rounded-sm border border-[#C8A15A]/40 bg-[#110F0C] p-6">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#E7CA88]">300 DPI PRINTABLE BUNDLE · 7 POSTERS</div>
            <h3 className="font-serif-display mt-1.5 text-2xl font-bold">Printable First Age Fine Art Poster Pack</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#D0C6B4]">
              6 full-resolution character art posters (Melkor, Fëanor, Galadriel, Fingolfin, Lúthien, Manwë) plus our panoramic Two Trees print — sized for A2 / 24&times;36&quot; framing at home or any local print shop.
            </p>
            <div className="mt-5 flex items-center justify-between">
              <span className="text-lg font-bold text-[#F1E9DA]">$15 / 59 zł</span>
              <a href={SITE.shopifyStore} target="_blank" rel="noreferrer" className="foil-button gold-button px-4 py-2 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]">
                Get Instant Download →
              </a>
            </div>
          </SpotlightCard>
          <SpotlightCard sheen className="rounded-sm border border-[#2C261D] bg-[#110F0C] p-6">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">4K WALLPAPERS + ILLUSTRATED PDF</div>
            <h3 className="font-serif-display mt-1.5 text-2xl font-bold">Ultimate Chronicles of Arda 4K Art Vault</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#D0C6B4]">
              Every cinema still, luxury collector render, and the complete Illustrated First Age Compendium PDF in one instant archive.
            </p>
            <div className="mt-5 flex items-center justify-between">
              <span className="text-lg font-bold text-[#F1E9DA]">$9 / 39 zł</span>
              <a href="/free-guide" className="rounded-sm border border-[#C8A15A]/60 px-4 py-2 text-xs font-bold text-[#E7CA88] hover:bg-[#C8A15A] hover:text-[#080706]">
                Preview Free Sample →
              </a>
            </div>
          </SpotlightCard>
        </div>
      </div>

      {/* Recommended Tolkien Reading Shelf (Affiliate Ready) */}
      <div className="mt-16 rounded-sm border border-[#2C261D] bg-[#0F0D0A] p-7">
        <div className="text-xs font-bold tracking-widest text-[#C8A15A]">ESSENTIAL FIRST AGE READING</div>
        <h2 className="font-serif-display mt-1.5 text-2xl font-bold">Follow Along With the Original Illustrated Hardcovers</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3 text-xs">
          <a href="https://www.amazon.com/s?k=The+Silmarillion+Illustrated+by+J.R.R.+Tolkien" target="_blank" rel="noreferrer" className="rounded-sm border border-[#2C261D] bg-[#110F0C] p-4 hover:border-[#C8A15A]">
            <div className="font-serif-display text-base font-bold text-[#F1E9DA]">The Silmarillion (Author-Illustrated)</div>
            <div className="mt-1 text-[#9A9080]">The foundational First Age chronicle — read alongside Parts I–IX →</div>
          </a>
          <a href="https://www.amazon.com/s?k=The+Children+of+Hurin+Illustrated+Alan+Lee" target="_blank" rel="noreferrer" className="rounded-sm border border-[#2C261D] bg-[#110F0C] p-4 hover:border-[#C8A15A]">
            <div className="font-serif-display text-base font-bold text-[#F1E9DA]">The Children of Húrin</div>
            <div className="mt-1 text-[#9A9080]">The full tragic tale of Túrin Turambar (featured in Part VI) →</div>
          </a>
          <a href="https://www.amazon.com/s?k=Beren+and+Luthien+Tolkien+Alan+Lee" target="_blank" rel="noreferrer" className="rounded-sm border border-[#2C261D] bg-[#110F0C] p-4 hover:border-[#C8A15A]">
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
