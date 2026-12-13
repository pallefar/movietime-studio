"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, Check, Gift } from "lucide-react";
import Link from "next/link";

export function DiscountBanner({ shopifyUrl }: { shopifyUrl: string }) {
  const [code, setCode] = useState("ARDA15");
  const [pct, setPct] = useState(15);
  const [label, setLabel] = useState("Launch Sale · 15% OFF Everything + Up to +100 Giveaway Tickets");
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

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
      setCopied(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setCopied(false);
      setFailed(false);
    }, 2500);
  };

  return (
    <div className="discount-banner">
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="max-w-xl">
          <div className="eyebrow">
            <span className="drop-beacon" /> Limited collector drop
          </div>
          <h2 className="font-serif-display mt-2 text-xl font-semibold text-[#F7F1E3]">{label}</h2>
          <p className="mt-2 text-xs leading-relaxed text-[#CFC5B2]">
            Use <strong className="text-[#E7CA88]">{code}</strong> for {pct}% off storewide. Each order earns 25–100 tickets for the monthly draw.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={copyCode}
            aria-label={copied ? "Discount code copied" : `Copy discount code ${code}`}
            aria-live="polite"
            className="copy-code tactile"
            data-copied={copied}
          >
            {copied ? <span className="stamp inline-flex items-center gap-2">Copied <Check size={15} /></span> : <>{code}<Copy size={15} /></>}
          </button>
          {failed && <span role="status" className="text-xs">Copy manually: {code}</span>}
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
            className="foil-button gold-button px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#080706] transition hover:bg-[#E7CA88]"
          >
            Apply {pct}% off ↗
          </a>
          <Link
            href="/giveaway"
            className="inline-flex items-center gap-1.5 foil-button border border-[#3B3326] bg-[#16130E] px-4 py-3 text-xs font-semibold text-[#E7CA88] transition hover:border-[#C8A15A]"
          >
            <Gift className="h-3.5 w-3.5" />
            Claim Order Tickets
          </Link>
        </div>
      </div>
    </div>
  );
}
