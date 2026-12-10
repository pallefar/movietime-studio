"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { EPISODES } from "@/lib/content";

interface Member {
  email: string;
  name: string;
  tier: string;
  votes?: string[];
}

const VOTE_TOPICS = [
  "The Complete History of Morgoth (30-Min Explainer)",
  "Fëanor vs. Fingolfin — The Feud That Split the Noldor",
  "Ungoliant: What Was the Spider Before the World?",
  "The Fall of Gondolin — Architecture & Battle Breakdown",
];

export default function MembersVaultPage() {
  const [member, setMember] = useState<Member | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("coa_member_email");
    if (saved) {
      fetch("/api/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", email: saved }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.member && setMember(d.member));
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", email }),
    });
    const d = await res.json();
    if (!res.ok) return setError(d.error || "Not found");
    localStorage.setItem("coa_member_email", d.member.email);
    setMember(d.member);
  };

  const handleVote = async (topic: string) => {
    if (!member) return;
    const res = await fetch("/api/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "vote", email: member.email, topic }),
    });
    const d = await res.json();
    if (res.ok && d.member) setMember(d.member);
  };

  if (!member) {
    return (
      <div className="mx-auto max-w-md px-5 py-20">
        <div className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-8">
          <div className="text-xs font-bold tracking-widest text-[#C8A15A]">INNER CIRCLE VAULT</div>
          <h1 className="font-serif-display mt-2 text-2xl font-bold">Member Sign In</h1>
          <form onSubmit={handleLogin} className="mt-5 space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Member email address"
              className="w-full rounded-xl border border-[#352E22] bg-[#080706] px-3.5 py-2.5 text-sm text-[#F1E9DA]"
            />
            {error && <div className="text-xs text-red-400">{error}</div>}
            <button className="w-full rounded-xl bg-[#C8A15A] py-2.5 text-sm font-bold text-[#080706]">
              Enter Member Vault
            </button>
          </form>
          <div className="mt-5 border-t border-[#2C261D] pt-4 text-xs text-[#9A9080]">
            Not a member yet?{" "}
            <Link href="/membership" className="font-semibold text-[#E7CA88] underline">
              Join from $4/mo →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C261D] pb-6">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-[#E7CA88]">
            ACTIVE TIER: {member.tier.replace("-", " ")}
          </div>
          <h1 className="font-serif-display mt-1 text-3xl font-bold">Welcome back, {member.name}</h1>
        </div>
        <button
          onClick={() => {
            localStorage.removeItem("coa_member_email");
            setMember(null);
          }}
          className="rounded-lg border border-[#352E22] px-3.5 py-1.5 text-xs text-[#9A9080] hover:text-white"
        >
          Sign Out
        </button>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl border border-[#C8A15A]/40 bg-[#110F0C] p-6">
          <div className="text-xs font-bold text-[#C8A15A]">DOWNLOAD VAULT</div>
          <h2 className="font-serif-display mt-1 text-xl font-bold">Collector&apos;s Assets</h2>
          <div className="mt-4 space-y-2.5">
            <a href="/downloads/Chronicles_of_Arda_First_Age_Compendium.pdf" download className="block rounded-lg bg-[#C8A15A] py-2.5 text-center text-xs font-bold text-[#080706]">
              Download Compendium PDF
            </a>
            <a href="/downloads/Chronicles_of_Arda_Wallpapers_Pack.zip" download className="block rounded-lg border border-[#C8A15A]/60 py-2.5 text-center text-xs font-semibold text-[#E7CA88]">
              Download 4K Wallpapers Pack
            </a>
          </div>
        </div>

        <div className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6 md:col-span-2">
          <div className="text-xs font-bold text-[#C8A15A]">MEMBER POLL · NEXT 30-MIN EXPLAINER</div>
          <h2 className="font-serif-display mt-1 text-xl font-bold">Vote on Our Next Deep-Dive Video</h2>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {VOTE_TOPICS.map((t) => {
              const voted = member.votes?.includes(t);
              return (
                <button
                  key={t}
                  onClick={() => handleVote(t)}
                  className={`rounded-xl border px-3.5 py-3 text-left text-xs font-medium transition ${
                    voted ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-300" : "border-[#352E22] bg-[#080706] text-[#D8CEBC] hover:border-[#C8A15A]"
                  }`}
                >
                  {voted ? "✓ Voted: " : "Vote: "}
                  {t}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-10">
        <div className="text-xs font-bold tracking-widest text-[#C8A15A]">EARLY ACCESS SCREENING ROOM</div>
        <h2 className="font-serif-display mt-1 text-2xl font-bold">Full Episodes + Upcoming Part III Preview</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          {EPISODES.map((ep) => (
            <div key={ep.id} className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-4">
              <div className="text-xs font-bold text-[#C8A15A]">{ep.part} · {ep.duration}</div>
              <div className="font-serif-display mt-1 text-lg font-bold">{ep.title}</div>
              <a
                href={`https://youtu.be/${ep.youtubeId}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-xs font-semibold text-[#E7CA88] hover:underline"
              >
                Watch Full 1080p Film →
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
