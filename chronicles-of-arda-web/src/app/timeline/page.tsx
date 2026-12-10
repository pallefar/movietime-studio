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
        <div className="text-xs font-bold tracking-widest text-[#C8A253]">CHRONOLOGICAL ARCHIVE</div>
        <h1 className="font-serif-display mt-2 text-4xl font-bold md:text-5xl">
          First Age Timeline &amp; Character Dossiers
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-[#CFCAC0]">
          Trace every turning point of Tolkien&apos;s Elder Days in exact watch order, and explore the Valar, Elven princes, and Dark Lords shaping Arda.
        </p>

        <div className="mt-10 space-y-4 border-l-2 border-[#C8A253]/40 pl-6">
          {TIMELINE_EVENTS.map((ev, i) => (
            <div key={i} className="relative rounded-2xl border border-[#252836] bg-[#12141B] p-5">
              <span className="absolute -left-[33px] top-6 h-3.5 w-3.5 rounded-full border-2 border-[#C8A253] bg-[#0B0C10]" />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider text-[#E8C97A]">{ev.age}</span>
                <span className="rounded-full border border-[#2C3042] px-2.5 py-0.5 text-[11px] text-[#A6A298]">{ev.part}</span>
              </div>
              <h2 className="font-serif-display mt-1.5 text-xl font-bold">{ev.title}</h2>
              <p className="mt-2 text-sm text-[#CFCAC0]">{ev.summary}</p>
              {ev.youtubeId && (
                <a
                  href={`https://youtu.be/${ev.youtubeId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-block text-xs font-semibold text-[#E8C97A] hover:underline"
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
            <div className="text-xs font-bold tracking-widest text-[#C8A253]">DRAMATIS PERSONAE</div>
            <h2 className="font-serif-display mt-1 text-3xl font-bold">Characters of the Elder Days</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {HOUSES.map((h) => (
              <button
                key={h}
                onClick={() => setHouse(h)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  house === h
                    ? "bg-[#C8A253] text-[#0B0C10]"
                    : "border border-[#2C3042] bg-[#12141B] text-[#CFCAC0] hover:border-[#C8A253]"
                }`}
              >
                {h}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 md:grid-cols-3">
          {filtered.map((c) => (
            <div key={c.id} className="overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B]">
              <div className="aspect-[4/4] overflow-hidden bg-[#0E0F14]">
                <img src={c.image} alt={c.name} className="h-full w-full object-cover" />
              </div>
              <div className="p-5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A253]">
                  {c.house} · {c.era}
                </div>
                <h3 className="font-serif-display mt-1 text-xl font-bold">{c.name}</h3>
                <div className="text-xs text-[#A6A298]">{c.title}</div>
                <p className="mt-3 text-xs leading-relaxed text-[#CFCAC0]">{c.bio}</p>
                <div className="mt-4 flex items-center justify-between border-t border-[#252836] pt-3 text-xs">
                  <a
                    href={`https://youtu.be/${c.episodeId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#E8C97A] hover:underline"
                  >
                    Watch Episode →
                  </a>
                  <Link href="/shop" className="text-[#A6A298] hover:text-[#F4EFE6]">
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
