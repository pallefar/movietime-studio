"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MEMBERSHIP_TIERS } from "@/lib/content";

export default function MembershipPage() {
  const router = useRouter();
  const [annual, setAnnual] = useState(false);
  const [selectedTier, setSelectedTier] = useState<string>("chronicler");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const tierObj = MEMBERSHIP_TIERS.find((t) => t.id === selectedTier);
      // If a live Stripe Payment Link is configured in env, redirect to Stripe Checkout
      if (tierObj?.stripeUrl) {
        window.location.href = tierObj.stripeUrl;
        return;
      }
      const res = await fetch("/api/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join", email, name, tier: selectedTier }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join");
      localStorage.setItem("coa_member_email", data.member.email);
      router.push("/members");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-16">
      <div className="text-center">
        <div className="text-xs font-bold tracking-widest text-[#C8A253]">BUILT-IN MEMBERSHIP SITE + YOUTUBE SYNC</div>
        <h1 className="font-serif-display mt-2 text-4xl font-bold md:text-5xl">Join the Chronicles of Arda Inner Circle</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-[#CFCAC0]">
          Unlock early access to every Silmarillion Part, ad-free 4K downloads, exclusive 20–30 minute Deep-Dive Explainers, and Producer credits on our Phase 3 Feature Film. When YouTube Channel Memberships activate, website members receive automatic parity perks.
        </p>

        <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#2C3042] bg-[#12141B] p-1 text-xs">
          <button
            onClick={() => setAnnual(false)}
            className={`rounded-full px-4 py-1.5 font-semibold ${!annual ? "bg-[#C8A253] text-[#0B0C10]" : "text-[#A6A298]"}`}
          >
            Monthly
          </button>
          <button
            onClick={() => setAnnual(true)}
            className={`rounded-full px-4 py-1.5 font-semibold ${annual ? "bg-[#C8A253] text-[#0B0C10]" : "text-[#A6A298]"}`}
          >
            Annual (Save 20%)
          </button>
        </div>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {MEMBERSHIP_TIERS.map((t) => {
          const active = selectedTier === t.id;
          return (
            <div
              key={t.id}
              onClick={() => setSelectedTier(t.id)}
              className={`cursor-pointer rounded-2xl border p-6 transition ${
                active ? "border-[#C8A253] bg-[#171923] ring-1 ring-[#C8A253]" : "border-[#252836] bg-[#12141B] hover:border-[#3A3E54]"
              }`}
            >
              <div className="text-xs font-bold uppercase tracking-wider text-[#E8C97A]">{t.badge}</div>
              <h2 className="font-serif-display mt-1 text-2xl font-bold">{t.name}</h2>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-4xl font-bold">${annual ? t.priceAnnual : t.priceMonthly}</span>
                <span className="text-xs text-[#A6A298]">/mo {annual ? "(billed yearly)" : ""}</span>
              </div>
              <ul className="mt-5 space-y-2.5 text-xs leading-relaxed text-[#CFCAC0]">
                {t.perks.map((p) => (
                  <li key={p}>✦ {p}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleJoin} className="mx-auto mt-10 max-w-lg rounded-2xl border border-[#C8A253]/40 bg-[#12141B] p-7">
        <div className="font-serif-display text-xl font-bold text-[#E8C97A]">
          Activate {MEMBERSHIP_TIERS.find((t) => t.id === selectedTier)?.name} Access
        </div>
        <p className="mt-1 text-xs text-[#A6A298]">
          Connect Stripe Payment Links via env vars (`NEXT_PUBLIC_STRIPE_*`) for live billing, or preview instant Member Vault access below.
        </p>
        <div className="mt-4 space-y-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your Name (for Closing Credits)"
            className="w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] px-3.5 py-2.5 text-sm text-[#F4EFE6] focus:border-[#C8A253] focus:outline-none"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address *"
            className="w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] px-3.5 py-2.5 text-sm text-[#F4EFE6] focus:border-[#C8A253] focus:outline-none"
          />
          {error && <div className="text-xs text-red-400">{error}</div>}
          <button
            disabled={busy}
            className="w-full rounded-xl bg-[#C8A253] py-3 text-sm font-bold text-[#0B0C10] hover:bg-[#E8C97A]"
          >
            {busy ? "Activating..." : "Continue to Member Vault →"}
          </button>
        </div>
      </form>
    </div>
  );
}
