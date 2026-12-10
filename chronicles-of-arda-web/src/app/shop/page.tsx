import { MERCH_ITEMS, SITE } from "@/lib/content";

export default function ShopPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-16">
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
    </div>
  );
}
