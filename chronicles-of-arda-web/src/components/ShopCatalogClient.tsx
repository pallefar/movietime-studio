"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SpotlightCard } from "@/components/SpotlightCard";
import { GoldProgress } from "@/components/GoldProgress";
import {
  Check,
  Gift,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Ticket,
  X,
  ChevronDown,
  Package,
} from "lucide-react";

export type MerchItemView = {
  title: string;
  price: string;
  compareAt?: string;
  badge?: string;
  giveawayBonus?: string;
  image: string;
  url: string;
  category: string;
};

type CurrencyCode = "USD" | "EUR" | "PLN" | "GBP";

const CURRENCY_META: Record<CurrencyCode, { symbol: string; rate: number; suffix?: boolean }> = {
  USD: { symbol: "$", rate: 1 },
  EUR: { symbol: "€", rate: 0.92 },
  PLN: { symbol: " zł", rate: 3.95, suffix: true },
  GBP: { symbol: "£", rate: 0.79 },
};

const STORE_FAQS = [
  {
    q: "How does the ARDA15 15% discount & Monthly Giveaway tickets stack?",
    a: "Every Shopify link on this page automatically applies code ARDA15 at checkout for 15% off storewide. Every completed order also earns +25 to +100 verified tickets into our monthly $500+ Tolkien Collector's Vault Giveaway — just claim your order number on the Giveaway page.",
  },
  {
    q: "Where do orders ship from & how fast is delivery?",
    a: "Apparel, desk mats, mugs, and fine art prints are produced and fulfilled regionally from US, EU (including Poland/Germany), and UK print-on-demand hubs — keeping shipping fast (typically 4–8 business days) with zero surprise customs inside the US & EU.",
  },
  {
    q: "What is the fit & fabric quality of the First Age hoodies and tees?",
    a: "Our heavyweight hoodies are crafted from 480gsm vintage-washed combed cotton with reinforced double-lined hoods and metallic-gold screen/embroidery detailing. They fit slightly relaxed (true-to-size for a modern silhouette; size up one for an oversized streetwear drape).",
  },
  {
    q: "What if an item arrives damaged or doesn't fit?",
    a: "Every physical piece is backed by our 30-Day Collector Quality Replacement Guarantee. If a print, seam, or shipment arrives flawed, we replace it free of charge.",
  },
];

function parseUsd(priceStr: string): number {
  const n = parseFloat(String(priceStr || "0").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function parseTickets(bonus?: string): number {
  const m = String(bonus || "").match(/(\d+)/);
  return m ? Number(m[1]) : 25;
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
}

function buildAutoDiscountUrl(shopifyBase: string, rawUrl: string, itemTitle: string, placement: string): string {
  const base = shopifyBase.replace(/\/$/, "");
  const slug = slugify(itemTitle);
  const utm = `utm_source=chronicles_web&utm_medium=${encodeURIComponent(placement)}&utm_campaign=arda15_launch&utm_content=${encodeURIComponent(slug)}`;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.includes("shop.chroniclesofarda.com")) {
      const targetPath = `${parsed.pathname}${parsed.search ? `${parsed.search}&` : "?"}${utm}`;
      return `${base}/discount/ARDA15?redirect=${encodeURIComponent(targetPath)}`;
    }
  } catch {}
  return `${base}/discount/ARDA15?${utm}`;
}

function CatalogDialog({ children, onDismiss }: { children: React.ReactNode; onDismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function dismiss() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      ref.current?.close();
      onDismiss();
    } else {
      setClosing(true);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="catalog-dialog-title"
      className="catalog-dialog"
      data-closing={closing}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onAnimationEnd={(event) => {
        if (event.animationName === "dialog-exit") {
          ref.current?.close();
          onDismiss();
        }
      }}
    >
      <div className="relative p-5 sm:p-7">
        <button type="button" onClick={dismiss} aria-label="Close dialog" className="absolute right-4 top-4 p-2 text-[#dfc694] hover:text-white">
          <X size={19} />
        </button>
        {children}
      </div>
    </dialog>
  );
}

export function ShopCatalogClient({
  items,
  shopifyStore,
}: {
  items: MerchItemView[];
  shopifyStore: string;
}) {
  const [category, setCategory] = useState<string>("All");
  const [sortBy, setSortBy] = useState<"featured" | "price-asc" | "price-desc" | "tickets">("featured");
  const [currency, setCurrency] = useState<CurrencyCode>("USD");
  const [selectedTitles, setSelectedTitles] = useState<string[]>([]);
  const [quickView, setQuickView] = useState<MerchItemView | null>(null);
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    items.forEach((m) => set.add(m.category));
    return Array.from(set);
  }, [items]);

  const fmt = (usd: number) => {
    const meta = CURRENCY_META[currency];
    const val = Math.round(usd * meta.rate);
    return meta.suffix ? `${val}${meta.symbol}` : `${meta.symbol}${val}`;
  };

  const filtered = useMemo(() => {
    const list = category === "All" ? [...items] : items.filter((m) => m.category === category);
    if (sortBy === "price-asc") list.sort((a, b) => parseUsd(a.price) - parseUsd(b.price));
    else if (sortBy === "price-desc") list.sort((a, b) => parseUsd(b.price) - parseUsd(a.price));
    else if (sortBy === "tickets") list.sort((a, b) => parseTickets(b.giveawayBonus) - parseTickets(a.giveawayBonus));
    return list;
  }, [items, category, sortBy]);

  const toggleBundleItem = (title: string) => {
    setSelectedTitles((prev) => (prev.includes(title) ? prev.filter((x) => x !== title) : [...prev, title]));
  };

  const bundleStats = useMemo(() => {
    const chosen = items.filter((m) => selectedTitles.includes(m.title));
    const subtotalUsd = chosen.reduce((acc, m) => acc + parseUsd(m.price), 0);
    const discountedUsd = subtotalUsd * 0.85;
    const savedUsd = subtotalUsd - discountedUsd;
    const tickets = chosen.reduce((acc, m) => acc + parseTickets(m.giveawayBonus), 0);
    const freeShipGoal = 100;
    const freeShipRemaining = Math.max(0, freeShipGoal - discountedUsd);
    const pctProgress = Math.min(100, Math.round((discountedUsd / freeShipGoal) * 100));
    return { chosen, subtotalUsd, discountedUsd, savedUsd, tickets, freeShipRemaining, pctProgress };
  }, [items, selectedTitles]);

  const trackShopClick = (label: string) => {
    try {
      const payload = JSON.stringify({
        source: "chronicles_web",
        medium: "shop_catalog",
        campaign: "arda15_launch",
        content: slugify(label),
        targetId: "shopify_outbound",
        path: "/shop",
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/utm-click", new Blob([payload], { type: "application/json" }));
      }
    } catch {}
  };

  return (
    <div className="catalog">
      {/* Trust & Conversion Assurance Bar (S10) */}
      <div className="my-7 grid gap-5 border-b border-[#2C261D] pb-7 text-xs text-[#CFC5B2] sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center gap-2.5">
          <Truck className="h-4 w-4 shrink-0 text-[#E7CA88]" />
          <span><strong className="text-[#F4ECDD]">US, EU &amp; UK Hubs</strong> · Fast tracked worldwide shipping</span>
        </div>
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#e7ca88]" />
          <span><strong className="text-[#F4ECDD]">30-Day Guarantee</strong> · Free replacement on any defect</span>
        </div>
        <div className="flex items-center gap-2.5">
          <Gift className="h-4 w-4 shrink-0 text-[#E7CA88]" />
          <span><strong className="text-[#F4ECDD]">+25–100 Tickets</strong> · Monthly $500+ Collector Giveaway</span>
        </div>
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-4 w-4 shrink-0 text-[#E7CA88]" />
          <span><strong className="text-[#F4ECDD]">Auto-Applied ARDA15</strong> · 15% OFF locked into every link</span>
        </div>
      </div>

      {/* Part V Premiere Limited Collector Drop Callout (S13) */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-sm border border-[#C8A15A]/45 bg-gradient-to-r from-[#18130B] via-[#100D09] to-[#1A120A] p-5">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E7CA88]">
            PART V PREMIERE COLLECTION
          </div>
          <div className="font-serif-display mt-1 text-xl font-bold text-[#F6EFE1]">
            Beren &amp; Lúthien
          </div>
          <p className="mt-1 text-xs text-[#B8AE9C]">
            Every purchase supports our independent cinema series and unlocks tickets for the monthly giveaway.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSizeGuide(true)}
          className="foil-button border border-[#C8A15A]/50 bg-[#14100B] px-4 py-2.5 text-xs font-semibold text-[#E7CA88] transition hover:border-[#E7CA88]"
        >
          <Ruler className="h-3.5 w-3.5" />
          Size &amp; Fit Chart (cm / in)
        </button>
      </div>

      {/* High-AOV Collector Bundles Showcase (S6) */}
      <div className="mb-10 grid gap-4 md:grid-cols-2">
        <SpotlightCard sheen className="bundle-card trio">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C8A15A]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F1D594]">
              <Package className="h-3 w-3" /> BEST VALUE · +175 GIVEAWAY TICKETS
            </span>
            <span className="text-xs font-bold text-[#e7ca88]">Free Shipping Tier</span>
          </div>
          <h3 className="font-serif-display mt-2 text-xl font-bold text-[#F5EDE0]">
            The First Age Collector&apos;s Trio
          </h3>
          <p className="mt-1 text-xs text-[#BEB4A2]">
            Pair any 480gsm First Age Hoodie + Starlight Crest Pendant + Two Trees Desk Mat — automatically unlocks Free Worldwide Shipping, 15% off with ARDA15, and +175 Giveaway tickets.
          </p>
          <a
            href={buildAutoDiscountUrl(shopifyStore, shopifyStore, "first-age-collectors-trio", "bundle_card")}
            target="_blank"
            rel="noreferrer"
            onClick={() => trackShopClick("bundle-first-age-trio")}
            className="mt-4 foil-button gold-button px-4 py-2 text-xs font-bold text-[#080706] transition hover:bg-[#E7CA88]"
          >
            Build Trio With 15% OFF →
          </a>
        </SpotlightCard>

        <SpotlightCard sheen className="bundle-card study">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3B3326] bg-[#18140E] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#E7CA88]">
              DESK &amp; READING SANCTUARY PACK
            </span>
            <span className="text-xs font-semibold text-[#C8A15A]">Save 15% · +75 Tickets</span>
          </div>
          <h3 className="font-serif-display mt-2 text-xl font-bold text-[#F5EDE0]">
            Loremaster&apos;s Study Set
          </h3>
          <p className="mt-1 text-xs text-[#BEB4A2]">
            Two Trees Panoramic Desk Mat + 15oz Collector&apos;s Mug + Framed Gallery Print — crafted for Tolkien reading nights and Part V watch parties.
          </p>
          <a
            href={buildAutoDiscountUrl(shopifyStore, shopifyStore, "loremasters-study-set", "bundle_card")}
            target="_blank"
            rel="noreferrer"
            onClick={() => trackShopClick("bundle-study-set")}
            className="mt-4 foil-button border border-[#C8A15A]/60 px-4 py-2 text-xs font-bold text-[#E7CA88] transition hover:bg-[#C8A15A] hover:text-[#080706]"
          >
            Shop Study Set (-15% ARDA15) →
          </a>
        </SpotlightCard>
      </div>

      {/* Filter Tabs + Sort + Multi-Currency Controls (S1, S2, S3) */}
      <div id="collection" className="flex scroll-mt-32 flex-wrap items-center justify-between gap-4 border-b border-[#2C261D] pb-4">
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => {
            const active = cat === category;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                aria-pressed={active}
                className="category-tab"
              >
                {cat.replace("Collector Streetwear · ", "")}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label htmlFor="sort-products" className="text-[#9A9080]">Sort:</label>
          <select
            id="sort-products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-[#2C261D] bg-[#110F0C] px-2.5 py-1.5 text-xs text-[#F1E9DA]"
          >
            <option value="featured">Featured Best-Sellers</option>
            <option value="price-asc">Price: Low → High</option>
            <option value="price-desc">Price: High → Low</option>
            <option value="tickets">Most Giveaway Tickets</option>
          </select>

          <label className="ml-1 text-[#9A9080]">Currency:</label>
          <div className="inline-flex overflow-hidden rounded-lg border border-[#2C261D] bg-[#110F0C]">
            {(["USD", "EUR", "PLN", "GBP"] as CurrencyCode[]).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={currency === c}
                onClick={() => setCurrency(c)}
                className={`px-2.5 py-1.5 text-[11px] font-bold transition ${
                  currency === c ? "bg-[#C8A15A] text-[#080706]" : "text-[#AFA595] hover:text-white"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Bundle & Free-Shipping Calculator Strip (S7) */}
      {bundleStats.chosen.length > 0 && (
        <div className="animate-fade-up mt-5 rounded-sm border border-[#C8A15A]/60 bg-[#15110B] p-4 shadow-[0_8px_30px_rgba(200,161,90,0.12)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 grow basis-80">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                <span className="text-[#F4ECDD]">
                  Collector Bundle: {bundleStats.chosen.length} item(s) · Est. Net Total{" "}
                  <strong className="text-[#E7CA88]">{fmt(bundleStats.discountedUsd)}</strong>{" "}
                  <span className="text-[#e7ca88]">(Save {fmt(bundleStats.savedUsd)} w/ ARDA15)</span>
                </span>
                <span key={bundleStats.tickets} className="reward-badge stamp" aria-live="polite">
                  <Ticket size={15} /> +{bundleStats.tickets} Giveaway Tickets
                </span>
              </div>
              <GoldProgress label="Free shipping" value={bundleStats.pctProgress} />
              <div role="status" className="mt-1 text-xs text-[#dac9a9]">
                {bundleStats.freeShipRemaining === 0
                  ? "✓ Free Worldwide Tracked Shipping tier unlocked!"
                  : `Add ${fmt(bundleStats.freeShipRemaining)} more to unlock Free Worldwide Tracked Shipping ($100+ tier)`}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedTitles([])}
                className="rounded-lg border border-[#3B3326] px-3 py-2 text-xs text-[#B8AE9C] hover:text-white"
              >
                Clear
              </button>
              <a
                href={buildAutoDiscountUrl(shopifyStore, shopifyStore, "custom-collector-bundle", "bundle_bar")}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackShopClick("bundle-checkout")}
                className="foil-button gold-button px-4 py-2 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                Checkout With 15% OFF →
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Product Grid with Auto-Applied ARDA15 Net Price & Quick View (S4, S5, S8, S14) */}
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((m) => {
          const usd = parseUsd(m.price);
          const netUsd = usd * 0.85;
          const isPicked = selectedTitles.includes(m.title);
          const discountHref = buildAutoDiscountUrl(shopifyStore, m.url, m.title, "shop_catalog");
          return (
            <SpotlightCard sheen
              key={m.title}
              className="group flex flex-col overflow-hidden rounded-sm border border-[#2C261D] bg-[#110F0C] transition hover:border-[#C8A15A] hover:shadow-[0_10px_32px_rgba(200,161,90,0.12)]"
            >
              <div className="relative aspect-square overflow-hidden bg-[#0E0F14]">
                <a
                  href={discountHref}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackShopClick(m.title)}
                  className="block h-full w-full"
                >
                  <img
                    src={m.image}
                    alt={m.title}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </a>
                {m.badge && (
                  <span className="absolute left-3 top-3 max-w-[65%] rounded-sm border border-[#C8A15A]/70 bg-[#080706]/85 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#F3D89B] backdrop-blur-sm">
                    {m.badge}
                  </span>
                )}
                {m.giveawayBonus && (
                  <span className="absolute bottom-3 left-3 reward-badge">
                    <Ticket size={14} /> {m.giveawayBonus}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setQuickView(m)}
                  className="absolute right-3 top-3 rounded-sm border border-white/20 bg-[#080706]/80 px-2.5 py-1 text-[10px] font-semibold text-[#F1E9DA] backdrop-blur-sm transition hover:border-[#C8A15A] hover:text-[#E7CA88]"
                >
                  Specs
                </button>
              </div>

              <div className="flex flex-1 flex-col p-5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">{m.category}</div>
                <a
                  href={discountHref}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackShopClick(m.title)}
                  className="font-serif-display mt-1 text-lg font-bold leading-snug text-[#F4ECDD] group-hover:text-[#E7CA88]"
                >
                  {m.title}
                </a>

                <div className="mt-3 flex flex-wrap items-baseline gap-2">
                  <span className="text-base font-bold text-[#E7CA88]">{fmt(netUsd)}</span>
                  <span className="text-xs text-[#7E7466] line-through">{fmt(usd)}</span>
                  <span className="rounded bg-[#C8A15A]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#E7CA88]">
                    -15% ARDA15
                  </span>
                </div>

                <div className="mt-auto flex items-center gap-2 pt-4">
                  <a
                    href={discountHref}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => trackShopClick(m.title)}
                    className="flex-1 foil-button gold-button px-3 py-2.5 text-center text-xs font-bold text-[#080706] transition hover:bg-[#E7CA88]"
                  >
                    Shop -15% →
                  </a>
                  <button
                    type="button"
                    onClick={() => toggleBundleItem(m.title)}
                    className={`rounded-sm border px-3 py-2.5 text-xs font-semibold transition ${
                      isPicked
                        ? "border-emerald-500/60 bg-emerald-950/60 text-emerald-300"
                        : "border-[#2C261D] bg-[#17140F] text-[#CFC5B2] hover:border-[#C8A15A]/60"
                    }`}
                    aria-pressed={isPicked}
                    aria-label={`${isPicked ? "Remove from" : "Add to"} bundle: ${m.title}`}
                    title={isPicked ? "Remove from Bundle Calculator" : "Add to Bundle Calculator"}
                  >
                    {isPicked ? <Check className="stamp h-3.5 w-3.5" /> : "+ Bundle"}
                  </button>
                </div>
              </div>
            </SpotlightCard>
          );
        })}
      </div>

      {/* Store FAQ Accordion (S12) */}
      <div className="mt-16 rounded-sm border border-[#2C261D] bg-[#0F0D0A] p-6 sm:p-7">
        <div className="text-xs font-bold tracking-widest text-[#C8A15A]">COLLECTOR&apos;S STORE FAQ</div>
        <h2 className="font-serif-display mt-1.5 text-2xl font-bold text-[#F4ECDD]">
          Shipping, Sizing, Quality Guarantee &amp; Giveaway Tickets
        </h2>
        <div className="mt-5 divide-y divide-[#252018]">
          {STORE_FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-3.5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`faq-${idx}`}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-[#F1E9DA] hover:text-[#E7CA88]"
                >
                  <span>{item.q}</span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-[#C8A15A] transition ${isOpen ? "rotate-180" : ""}`} />
                </button>
                <div className="faq-answer" aria-hidden={!isOpen} id={`faq-${idx}`}>
                  <div><p className="pt-3 text-sm leading-relaxed text-[#c7bcaa]">{item.a}</p></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick-View Product Spec Modal (S8) */}
      {quickView && (
        <CatalogDialog onDismiss={() => setQuickView(null)}>
          <div className="pr-9">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">{quickView.category}</div>
              <h3 id="catalog-dialog-title" className="font-serif-display mt-1 text-2xl font-bold text-[#F6EFE1]">{quickView.title}</h3>
            </div>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <img src={quickView.image} alt={quickView.title} className="aspect-square w-full rounded-sm object-cover border border-[#2C261D]" />
            <div className="flex flex-col justify-between text-xs text-[#CFC5B2]">
              <div className="space-y-2.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-bold text-[#E7CA88]">{fmt(parseUsd(quickView.price) * 0.85)}</span>
                  <span className="text-xs text-[#7E7466] line-through">{fmt(parseUsd(quickView.price))}</span>
                  <span className="rounded bg-[#C8A15A]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#E7CA88]">ARDA15</span>
                </div>
                <p>
                  Crafted for the Chronicles of Arda First Age collection. Fulfilled from US/EU/UK regional print studios with archival inks, heavyweight fabric or museum stock, and tracked delivery.
                </p>
                <ul className="space-y-1 text-[11px] text-[#B8AE9C]">
                  <li>✓ 15% discount code <strong>ARDA15</strong> auto-applied at checkout</li>
                  <li>✓ Unlocks <strong>{quickView.giveawayBonus || "+25 Giveaway Tickets"}</strong></li>
                  <li>✓ 30-Day Quality Replacement Guarantee</li>
                  <li>✓ Apple Pay, Google Pay, Shop Pay &amp; Major Cards</li>
                </ul>
              </div>
              <a
                href={buildAutoDiscountUrl(shopifyStore, quickView.url, quickView.title, "quick_view_modal")}
                target="_blank"
                rel="noreferrer"
                onClick={() => trackShopClick(`quickview-${quickView.title}`)}
                className="mt-4 foil-button gold-button px-4 py-3 text-center text-xs font-bold uppercase tracking-wider text-[#080706] hover:bg-[#E7CA88]"
              >
                Open in Shopify (-15% Applied) →
              </a>
            </div>
          </div>
        </CatalogDialog>
      )}

      {/* Size & Fit Chart Modal (S9) */}
      {showSizeGuide && (
        <CatalogDialog onDismiss={() => setShowSizeGuide(false)}>
          <div className="pr-9">
            <h3 id="catalog-dialog-title" className="font-serif-display text-xl font-bold text-[#E7CA88]">Heavyweight Apparel Size &amp; Fit Chart</h3>
          </div>
          <p className="mt-1.5 text-xs text-[#B8AE9C]">
            Relaxed unisex First Age fit. True-to-size for standard layering; size up 1 for an oversized streetwear drape.
          </p>
          <table className="mt-4 w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#2C261D] text-[#C8A15A]">
                <th className="py-2 text-left">Size</th>
                <th className="py-2 text-left">Chest (in / cm)</th>
                <th className="py-2 text-left">Length (in / cm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E1A14] text-[#DFD5C3]">
              <tr><td className="py-2 font-bold">S</td><td>20&quot; / 51 cm</td><td>27&quot; / 69 cm</td></tr>
              <tr><td className="py-2 font-bold">M</td><td>22&quot; / 56 cm</td><td>28&quot; / 71 cm</td></tr>
              <tr><td className="py-2 font-bold">L</td><td>24&quot; / 61 cm</td><td>29&quot; / 74 cm</td></tr>
              <tr><td className="py-2 font-bold">XL</td><td>26&quot; / 66 cm</td><td>30&quot; / 76 cm</td></tr>
              <tr><td className="py-2 font-bold">2XL</td><td>28&quot; / 71 cm</td><td>31&quot; / 79 cm</td></tr>
              <tr><td className="py-2 font-bold">3XL</td><td>30&quot; / 76 cm</td><td>32&quot; / 81 cm</td></tr>
            </tbody>
          </table>
        </CatalogDialog>
      )}
    </div>
  );
}
