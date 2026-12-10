"use client";

import { useState } from "react";
import { AGES_OF_ARDA } from "@/lib/universe-data";
import { Clock, Play, ChevronLeft, ChevronRight } from "lucide-react";

export function AgesScrubber() {
  const [activeIdx, setActiveIdx] = useState(0);
  const era = AGES_OF_ARDA[activeIdx];

  return (
    <div className="overflow-hidden rounded-2xl border border-[#2C261D] bg-[#110F0C] shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C261D] px-5 py-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A15A]">
            <Clock className="h-3.5 w-3.5" />
            Interactive Cosmic Timeline · Start to Finish
          </div>
          <h2 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F1E9DA]">
            The Six Ages of Arda (Before Time → Mount Doom)
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={activeIdx === 0}
            onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
            className="rounded-lg border border-[#352E22] bg-[#16130F] p-2 text-[#D8CEBC] hover:border-[#C8A15A] disabled:opacity-35"
            aria-label="Previous Age"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-xs font-bold text-[#E7CA88]">
            {activeIdx + 1} / {AGES_OF_ARDA.length}
          </span>
          <button
            type="button"
            disabled={activeIdx === AGES_OF_ARDA.length - 1}
            onClick={() => setActiveIdx((i) => Math.min(AGES_OF_ARDA.length - 1, i + 1))}
            className="rounded-lg border border-[#352E22] bg-[#16130F] p-2 text-[#D8CEBC] hover:border-[#C8A15A] disabled:opacity-35"
            aria-label="Next Age"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Interactive Era Stepper Bar */}
      <div className="grid grid-cols-2 gap-2 border-b border-[#2C261D] bg-[#0C0A08] p-4 sm:grid-cols-3 lg:grid-cols-6">
        {AGES_OF_ARDA.map((item, idx) => {
          const isAct = idx === activeIdx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`rounded-xl border px-3 py-2.5 text-left transition ${
                isAct
                  ? "border-[#E7CA88] bg-[#1B1711] shadow-lg"
                  : "border-[#262119] bg-[#110F0C] hover:border-[#C8A15A]/50"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.accent }} />
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#9E9A90]">Age 0{item.order}</span>
              </div>
              <div className={`font-serif-display mt-1 text-xs font-bold ${isAct ? "text-[#FFF6DB]" : "text-[#D0C6B4]"}`}>
                {item.name.split(" · ")[0]}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Age Deep View */}
      <div
        key={era.id}
        className="grid gap-6 p-6 md:grid-cols-12 animate-fade-up"
        style={{ background: `radial-gradient(circle at 12% 15%, ${era.accent}15, transparent 55%)` }}
      >
        <div className="md:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#080706]" style={{ backgroundColor: era.accent }}>
            {era.span}
          </div>
          <h3 className="font-serif-display mt-3 text-3xl font-bold text-[#F1E9DA]">{era.name}</h3>
          <p className="mt-3 text-sm leading-relaxed text-[#D8CEBC] md:text-base">{era.summary}</p>

          {era.youtubeId && (
            <a
              href={`https://youtu.be/${era.youtubeId}`}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#C8A15A] px-5 py-2.5 text-xs font-bold text-[#080706] transition hover:bg-[#E7CA88]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {era.youtubeLabel || "Watch Illustrated Episode"} →
            </a>
          )}
        </div>

        <div className="rounded-xl border border-[#2C261D] bg-[#080706]/80 p-5 md:col-span-5">
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#C8A15A]">
            Key Turning Points of This Era
          </div>
          <ul className="mt-3 space-y-2.5">
            {era.turningPoints.map((tp, i) => (
              <li key={tp} className="flex items-start gap-2.5 text-xs leading-relaxed text-[#E8E2D5]">
                <span
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-[#080706]"
                  style={{ backgroundColor: era.accent }}
                >
                  {i + 1}
                </span>
                <span>{tp}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
