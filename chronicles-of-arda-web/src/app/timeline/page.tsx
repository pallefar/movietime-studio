"use client";

import { useState } from "react";
import Link from "next/link";
import { CHARACTERS, TIMELINE_EVENTS } from "@/lib/content";

const HOUSES = ["All", "Valar", "Noldor", "Teleri & Sindar", "Shadow"] as const;

export default function TimelineAndCharactersPage() {
  const [house, setHouse] = useState<(typeof HOUSES)[number]>("All");
  const filtered = house === "All" ? CHARACTERS : CHARACTERS.filter((c) => c.house === house);

  return (
    <div className="mx-auto max-w-6xl px-5 py-16">
      {/* Interactive First Age Timeline */}
      <div>
        <div className="text-xs font-bold tracking-widest text-[#C8A15A]">CHRONOLOGICAL ARCHIVE</div>
        <h1 className="font-serif-display mt-2 text-4xl font-bold md:text-5xl">
          First Age Timeline &amp; Character Dossiers
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-[#D0C6B4]">
          Trace every turning point of Tolkien&apos;s Elder Days in exact watch order, and explore the Valar, Elven princes, and Dark Lords shaping Arda.
        </p>

        <div className="mt-10 space-y-4 border-l-2 border-[#C8A15A]/40 pl-6">
          {TIMELINE_EVENTS.map((ev, i) => (
            <div key={i} className="relative rounded-2xl border border-[#2C261D] bg-[#110F0C] p-5">
              <span className="absolute -left-[33px] top-6 h-3.5 w-3.5 rounded-full border-2 border-[#C8A15A] bg-[#080706]" />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider text-[#E7CA88]">{ev.age}</span>
                <span className="rounded-full border border-[#352E22] px-2.5 py-0.5 text-[11px] text-[#9A9080]">{ev.part}</span>
              </div>
              <h2 className="font-serif-display mt-1.5 text-xl font-bold">{ev.title}</h2>
              <p className="mt-2 text-sm text-[#D0C6B4]">{ev.summary}</p>
              {ev.youtubeId && (
                <a
                  href={`https://youtu.be/${ev.youtubeId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-block text-xs font-semibold text-[#E7CA88] hover:underline"
                >
                  Watch Illustrated Episode on YouTube →
                </a>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Filterable Character Dossiers */}
      <div className="mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-bold tracking-widest text-[#C8A15A]">DRAMATIS PERSONAE</div>
            <h2 className="font-serif-display mt-1 text-3xl font-bold">Characters of the Elder Days</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {HOUSES.map((h) => (
              <button
                key={h}
                onClick={() => setHouse(h)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  house === h
                    ? "bg-[#C8A15A] text-[#080706]"
                    : "border border-[#352E22] bg-[#110F0C] text-[#D0C6B4] hover:border-[#C8A15A]"
                }`}
              >
                {h}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 md:grid-cols-3">
          {filtered.map((c) => (
            <div key={c.id} className="overflow-hidden rounded-2xl border border-[#2C261D] bg-[#110F0C]">
              <div className="aspect-[4/4] overflow-hidden bg-[#0E0F14]">
                <img src={c.image} alt={c.name} className="h-full w-full object-cover" />
              </div>
              <div className="p-5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">
                  {c.house} · {c.era}
                </div>
                <h3 className="font-serif-display mt-1 text-xl font-bold">{c.name}</h3>
                <div className="text-xs text-[#9A9080]">{c.title}</div>
                <p className="mt-3 text-xs leading-relaxed text-[#D0C6B4]">{c.bio}</p>
                <div className="mt-4 flex items-center justify-between border-t border-[#2C261D] pt-3 text-xs">
                  <a
                    href={`https://youtu.be/${c.episodeId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#E7CA88] hover:underline"
                  >
                    Watch Episode →
                  </a>
                  <Link href="/shop" className="text-[#9A9080] hover:text-[#F1E9DA]">
                    Character Art &amp; Merch
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
