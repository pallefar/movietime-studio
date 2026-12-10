"use client";

import { useEffect, useState } from "react";
import { ArdaDleGame } from "@/components/games/ArdaDleGame";
import { HouseQuizGame } from "@/components/games/HouseQuizGame";
import { LoreTriviaGame } from "@/components/games/LoreTriviaGame";
import { TimelineSorterGame } from "@/components/games/TimelineSorterGame";
import { AinulindaleSynth } from "@/components/AinulindaleSynth";
import { Sparkles, Shield, Award, Music2, Clock, Flame } from "lucide-react";

type GameTab = "ardadle" | "timeline" | "house" | "trivia" | "synth";

const TABS: Array<{ id: GameTab; label: string; sub: string; icon: typeof Sparkles }> = [
  { id: "ardadle", label: "Arda-dle", sub: "24-Figure Daily Puzzle", icon: Sparkles },
  { id: "timeline", label: "Order of Ages", sub: "Chronology Sorter", icon: Clock },
  { id: "house", label: "Great House?", sub: "Personality + Relic", icon: Shield },
  { id: "trivia", label: "Loremaster", sub: "10-Q Ranked Trial", icon: Award },
  { id: "synth", label: "Ainulindalë", sub: "Live Creation Synth", icon: Music2 },
];

export function GamesArcade() {
  const [tab, setTab] = useState<GameTab>("ardadle");
  const [visitedTabs, setVisitedTabs] = useState<string[]>(["ardadle"]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("coa_arcade_visited_v1");
      if (saved) setVisitedTabs(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const openTab = (id: GameTab) => {
    setTab(id);
    setVisitedTabs((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        window.localStorage.setItem("coa_arcade_visited_v1", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const rankLabel =
    visitedTabs.length >= 5
      ? "Loremaster of Valinor"
      : visitedTabs.length >= 3
        ? "Chronicler of Rivendell"
        : "Explorer of Arda";

  return (
    <div className="space-y-6">
      {/* Persistent Scholar XP Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C8A253]/35 bg-[#12141B] px-4 py-3 text-xs">
        <div className="inline-flex items-center gap-2">
          <Flame className="h-4 w-4 text-[#E8C97A]" />
          <span className="text-[#BEB9AF]">
            Scholar Rank: <strong className="text-[#E8C97A]">{rankLabel}</strong>
          </span>
        </div>
        <div className="text-[#9E9A90]">
          Trials Explored: <strong className="text-[#F4EFE6]">{visitedTabs.length} / 5</strong>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => openTab(t.id)}
              className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                active
                  ? "border-[#E8C97A] bg-gradient-to-br from-[#C8A253]/20 to-[#141722] shadow-lg shadow-[#C8A253]/10"
                  : "border-[#252836] bg-[#12141B] hover:border-[#C8A253]/60"
              }`}
            >
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  active ? "bg-[#C8A253] text-[#0B0C10]" : "bg-[#1A1E2B] text-[#E8C97A]"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-serif-display text-sm font-bold text-[#F4EFE6]">{t.label}</div>
                <div className="truncate text-[11px] text-[#9E9A90]">{t.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Keep all 5 game panes mounted so switching tabs never loses live progress */}
      <div className={tab === "ardadle" ? "block" : "hidden"}><ArdaDleGame /></div>
      <div className={tab === "timeline" ? "block" : "hidden"}><TimelineSorterGame /></div>
      <div className={tab === "house" ? "block" : "hidden"}><HouseQuizGame /></div>
      <div className={tab === "trivia" ? "block" : "hidden"}><LoreTriviaGame /></div>
      <div className={tab === "synth" ? "block" : "hidden"}><AinulindaleSynth /></div>
    </div>
  );
}
