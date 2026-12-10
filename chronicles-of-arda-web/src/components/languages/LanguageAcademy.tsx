"use client";

import { useEffect, useState } from "react";
import { ARDA_LANGUAGES, type LanguageId } from "@/lib/languages-data";
import { LanguageLessonRunner } from "@/components/languages/LanguageLessonRunner";
import { ElvishNameForger } from "@/components/languages/ElvishNameForger";
import { RuneScriptStudio } from "@/components/languages/RuneScriptStudio";
import { ArdaDictionary } from "@/components/languages/ArdaDictionary";
import {
  BookOpen,
  CheckCircle2,
  Feather,
  Flame,
  GraduationCap,
  Play,
  Sparkles,
  Trophy,
} from "lucide-react";

type AcademyTab = "courses" | "forger" | "runes" | "dictionary";

interface ProgressState {
  xp: number;
  streak: number;
  completedUnits: string[];
}

const STORAGE_KEY = "coa_lingua_arda_v1";

function getFluencyRank(xp: number): string {
  if (xp >= 450) return "Master Philologist of Valinor";
  if (xp >= 250) return "High Scribe of Rivendell";
  if (xp >= 120) return "Speaker of Eldamar";
  if (xp >= 40) return "Apprentice of Cuiviénen";
  return "Traveler of Arda";
}

export function LanguageAcademy() {
  const [tab, setTab] = useState<AcademyTab>("courses");
  const [selectedLangId, setSelectedLangId] = useState<LanguageId>("quenya");
  const [activeUnitId, setActiveUnitId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProgressState>({ xp: 0, streak: 1, completedUnits: [] });

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setProgress(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const saveProgress = (next: ProgressState) => {
    setProgress(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const selectedLang = ARDA_LANGUAGES.find((l) => l.id === selectedLangId) || ARDA_LANGUAGES[0];
  const activeUnit = activeUnitId
    ? selectedLang.units.find((u) => u.id === activeUnitId) || null
    : null;

  const totalUnits = ARDA_LANGUAGES.reduce((acc, l) => acc + l.units.length, 0);

  const handleLessonComplete = (xpEarned: number, unitId: string) => {
    const completedUnits = progress.completedUnits.includes(unitId)
      ? progress.completedUnits
      : [...progress.completedUnits, unitId];
    saveProgress({
      xp: progress.xp + xpEarned,
      streak: Math.max(progress.streak, 1),
      completedUnits,
    });
  };

  return (
    <div className="space-y-8">
      {/* Persistent Duolingo-Style Academy HUD */}
      <div className="grid gap-3 rounded-2xl border border-[#C8A15A]/40 bg-gradient-to-r from-[#15120E] via-[#110F0C] to-[#14110D] p-4 sm:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl border border-[#2C261D] bg-[#080706]/80 px-4 py-3">
          <Trophy className="h-5 w-5 text-[#E7CA88]" />
          <div>
            <div className="font-serif-display text-lg font-bold text-[#E7CA88]">{progress.xp} XP</div>
            <div className="text-[11px] text-[#9E9A90]">Total Fluency XP</div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-[#2C261D] bg-[#080706]/80 px-4 py-3">
          <Flame className="h-5 w-5 text-amber-400" />
          <div>
            <div className="font-serif-display text-lg font-bold text-amber-300">Day {progress.streak}</div>
            <div className="text-[11px] text-[#9E9A90]">Active Study Streak</div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-[#2C261D] bg-[#080706]/80 px-4 py-3">
          <GraduationCap className="h-5 w-5 text-emerald-400" />
          <div>
            <div className="font-serif-display text-lg font-bold text-emerald-300">
              {progress.completedUnits.length} / {totalUnits}
            </div>
            <div className="text-[11px] text-[#9E9A90]">Units Mastered</div>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-[#2C261D] bg-[#080706]/80 px-4 py-3">
          <Sparkles className="h-5 w-5 text-sky-400" />
          <div className="min-w-0">
            <div className="truncate font-serif-display text-sm font-bold text-[#F1E9DA]">
              {getFluencyRank(progress.xp)}
            </div>
            <div className="text-[11px] text-[#9E9A90]">Current Rank</div>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { id: "courses" as const, label: "8-Language Courses", sub: "Duolingo-Style Lessons", icon: GraduationCap },
          { id: "forger" as const, label: "Elvish Name Forger", sub: "Quenya, Sindarin & Khuzdul", icon: Sparkles },
          { id: "runes" as const, label: "Rune & Script Studio", sub: "Live Cirth & Ring Script", icon: Feather },
          { id: "dictionary" as const, label: "Living Dictionary", sub: "Search All 8 Tongues", icon: BookOpen },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setActiveUnitId(null);
              }}
              className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                active
                  ? "border-[#E7CA88] bg-gradient-to-br from-[#C8A15A]/20 to-[#14110D] shadow-lg"
                  : "border-[#2C261D] bg-[#110F0C] hover:border-[#C8A15A]/60"
              }`}
            >
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  active ? "bg-[#C8A15A] text-[#080706]" : "bg-[#1A1611] text-[#E7CA88]"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <div className="font-serif-display text-sm font-bold text-[#F1E9DA]">{item.label}</div>
                <div className="text-[11px] text-[#9E9A90]">{item.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DUOLINGO-STYLE 8-LANGUAGE COURSES */}
      {tab === "courses" && (
        activeUnit ? (
          <LanguageLessonRunner
            language={selectedLang}
            unit={activeUnit}
            onComplete={handleLessonComplete}
            onExit={() => setActiveUnitId(null)}
          />
        ) : (
          <div className="space-y-8">
            {/* 8-Tongue Selector Grid */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ARDA_LANGUAGES.map((lang) => {
                const isSel = lang.id === selectedLangId;
                const doneCount = lang.units.filter((u) => progress.completedUnits.includes(u.id)).length;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setSelectedLangId(lang.id)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      isSel
                        ? "border-[#E7CA88] bg-[#191510] shadow-lg"
                        : "border-[#2C261D] bg-[#110F0C] hover:border-[#C8A15A]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: lang.accent }} />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#9E9A90]">
                        {doneCount}/{lang.units.length} Done
                      </span>
                    </div>
                    <div className="font-serif-display mt-2 text-lg font-bold text-[#F1E9DA]">{lang.name}</div>
                    <div className="text-[11px] text-[#C8A15A]">{lang.difficulty} · {lang.scriptBadge.split(" · ")[0]}</div>
                  </button>
                );
              })}
            </div>

            {/* Selected Language Path & Units */}
            <div
              className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6 md:p-8 shadow-2xl"
              style={{ background: `radial-gradient(circle at 8% 12%, ${selectedLang.accent}14, #110F0C 58%)` }}
            >
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <span
                    className="inline-block rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#080706]"
                    style={{ backgroundColor: selectedLang.accent }}
                  >
                    {selectedLang.scriptBadge}
                  </span>
                  <h2 className="font-serif-display mt-3 text-3xl font-bold text-[#F1E9DA]">
                    {selectedLang.nativeName}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#D0C6B4]">{selectedLang.overview}</p>

                  <div className="mt-5 space-y-2 rounded-xl border border-[#2C261D] bg-[#080706]/80 p-4 text-xs">
                    <div>
                      <span className="text-[#8A8070]">Spoken by: </span>
                      <strong className="text-[#F1E9DA]">{selectedLang.speakers}</strong>
                    </div>
                    <div>
                      <span className="text-[#8A8070]">Real-world philological roots: </span>
                      <strong className="text-[#E7CA88]">{selectedLang.realWorldInspiration}</strong>
                    </div>
                    <div className="border-t border-[#241F18] pt-2">
                      <span className="text-[#8A8070]">Signature Phrase: </span>
                      <div className="font-serif-display mt-0.5 text-sm font-bold" style={{ color: selectedLang.accent }}>
                        &ldquo;{selectedLang.signaturePhrase}&rdquo;
                      </div>
                      <div className="text-[11px] italic text-[#9A9080]">&ldquo;{selectedLang.signatureMeaning}&rdquo;</div>
                    </div>
                  </div>
                </div>

                {/* Duolingo Learning Path Stepping Stones */}
                <div className="space-y-4 lg:col-span-7">
                  <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
                    Interactive Course Path · Start Any Unit Free
                  </div>
                  {selectedLang.units.map((unit, uIdx) => {
                    const completed = progress.completedUnits.includes(unit.id);
                    return (
                      <div
                        key={unit.id}
                        className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 transition ${
                          completed
                            ? "border-emerald-500/50 bg-emerald-950/15"
                            : "border-[#322B20] bg-[#0D0B09] hover:border-[#C8A15A]"
                        }`}
                      >
                        <div className="flex items-start gap-4">
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-serif-display text-lg font-bold text-[#080706]"
                            style={{ backgroundColor: completed ? "#34D399" : selectedLang.accent }}
                          >
                            {completed ? <CheckCircle2 className="h-6 w-6" /> : uIdx + 1}
                          </div>
                          <div>
                            <div className="font-serif-display text-lg font-bold text-[#F1E9DA]">{unit.title}</div>
                            <div className="mt-0.5 text-xs text-[#9A9080]">{unit.subtitle}</div>
                            <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                              <span className="rounded bg-[#1B1711] px-2 py-0.5 text-[#E7CA88]">
                                {unit.exercises.length} Interactive Challenges
                              </span>
                              <span className="rounded bg-[#1B1711] px-2 py-0.5 text-emerald-300">
                                +{unit.xpReward} Bonus XP
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setActiveUnitId(unit.id)}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#C8A15A] px-5 py-2.5 text-xs font-bold text-[#080706] transition hover:bg-[#E7CA88]"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          {completed ? "Practice Again" : "Start Lesson"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {tab === "forger" && <ElvishNameForger />}
      {tab === "runes" && <RuneScriptStudio />}
      {tab === "dictionary" && <ArdaDictionary />}
    </div>
  );
}
