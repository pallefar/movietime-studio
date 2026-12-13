"use client";

import { useEffect, useState } from "react";
import { Copy, Check, Sparkles, Gift } from "lucide-react";
import Link from "next/link";

export function DiscountBanner({ shopifyUrl }: { shopifyUrl: string }) {
  const [code, setCode] = useState("ARDA15");
  const [pct, setPct] = useState(15);
  const [label, setLabel] = useState("Launch Sale · 15% OFF Everything + Up to +100 Giveaway Tickets");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/promo-config")
      .then((r) => r.json())
      .then((d) => {
        if (d?.discount?.code) setCode(d.discount.code);
        if (d?.discount?.percent) setPct(Number(d.discount.percent));
        if (d?.discount?.label) setLabel(d.discount.label);
      })
      .catch(() => null);
  }, []);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="mb-10 overflow-hidden rounded-2xl border border-[#C8A15A]/60 bg-gradient-to-r from-[#1A150D] via-[#12100C] to-[#1B140B] p-5 sm:p-6 shadow-[0_0_40px_rgba(200,161,90,0.12)]">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C8A15A]/50 bg-[#C8A15A]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#F1D594]">
            <Sparkles className="h-3 w-3" />
            LIMITED COLLECTOR DROP · {pct}% OFF STOREWIDE
          </div>
          <h2 className="font-serif-display mt-2.5 text-2xl font-bold text-[#F7F1E3] sm:text-3xl">
            {label}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#CFC5B2] sm:text-sm">
            Apply code <strong className="text-[#E7CA88]">{code}</strong> at checkout on{" "}
            <strong>shop.chroniclesofarda.com</strong> for instant <strong>{pct}% savings</strong> — and every
            order automatically unlocks <strong>+25 to +100 verified tickets</strong> into our Monthly $500+ Tolkien
            Collector&apos;s Vault Giveaway.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-2 rounded-xl border border-dashed border-[#E7CA88] bg-[#0B0907] px-4 py-3 font-mono text-sm font-bold tracking-widest text-[#F7DC9A] transition hover:bg-[#1E1810]"
          >
            {code}
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4 text-[#C8A15A]" />}
          </button>
          <a
            href={`${shopifyUrl}/discount/${encodeURIComponent(code)}?utm_source=chronicles_web&utm_medium=discount_banner&utm_campaign=arda15_launch`}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              try {
                navigator.sendBeacon?.(
                  "/api/utm-click",
                  new Blob(
                    [JSON.stringify({ source: "chronicles_web", medium: "discount_banner", campaign: "arda15_launch", content: code, targetId: "shopify_discount_cta", path: "/shop" })],
                    { type: "application/json" }
                  )
                );
              } catch {}
            }}
            className="rounded-xl bg-[#C8A15A] px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#080706] transition hover:bg-[#E7CA88]"
          >
            Apply {pct}% Off in Store →
          </a>
          <Link
            href="/giveaway"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3B3326] bg-[#16130E] px-4 py-3 text-xs font-semibold text-[#E7CA88] transition hover:border-[#C8A15A]"
          >
            <Gift className="h-3.5 w-3.5" />
            Claim Order Tickets
          </Link>
        </div>
      </div>
    </div>
  );
}
