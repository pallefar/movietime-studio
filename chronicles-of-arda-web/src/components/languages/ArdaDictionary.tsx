"use client";

import { useMemo, useState } from "react";
import { ARDA_LANGUAGES, ARDA_LEXICON, type LanguageId } from "@/lib/languages-data";
import { BookOpen, Search, Volume2 } from "lucide-react";

export function ArdaDictionary() {
  const [langFilter, setLangFilter] = useState<"all" | LanguageId>("all");
  const [query, setQuery] = useState("");

  const langMap = useMemo(() => new Map(ARDA_LANGUAGES.map((l) => [l.id, l])), []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ARDA_LEXICON.filter((entry) => {
      if (langFilter !== "all" && entry.language !== langFilter) return false;
      if (q && !`${entry.word} ${entry.meaning} ${entry.literal || ""} ${entry.source}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [langFilter, query]);

  const speak = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.85;
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="rounded-2xl border border-[#252836] bg-[#12141B] p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252836] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <BookOpen className="h-3.5 w-3.5" />
            Searchable 8-Tongue Tolkien Lexicon &amp; Etymology Decoder
          </div>
          <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F4EFE6]">
            Living Dictionary of Arda ({filtered.length} Canonical Phrases)
          </h3>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8F8B82]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search friend, star, Mordor, Ring, Gandalf..."
            className="w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] py-2 pl-9 pr-3 text-xs text-[#F4EFE6] placeholder:text-[#767268] focus:border-[#C8A253] focus:outline-none"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setLangFilter("all")}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            langFilter === "all"
              ? "bg-[#C8A253] text-[#0B0C10]"
              : "border border-[#2C3042] bg-[#161923] text-[#CFCAC0] hover:border-[#C8A253]"
          }`}
        >
          All 8 Tongues
        </button>
        {ARDA_LANGUAGES.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => setLangFilter(l.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              langFilter === l.id
                ? "bg-[#C8A253] text-[#0B0C10]"
                : "border border-[#2C3042] bg-[#161923] text-[#CFCAC0] hover:border-[#C8A253]"
            }`}
          >
            {l.name}
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((entry) => {
          const lang = langMap.get(entry.language);
          return (
            <div
              key={`${entry.language}-${entry.word}`}
              className="flex flex-col justify-between rounded-xl border border-[#222635] bg-[#0D0F16] p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0B0C10]"
                    style={{ backgroundColor: lang?.accent || "#C8A253" }}
                  >
                    {lang?.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => speak(entry.speech)}
                    aria-label={`Pronounce ${entry.word}`}
                    className="rounded-md bg-[#1A1E2B] p-1.5 text-[#E8C97A] hover:bg-[#C8A253] hover:text-[#0B0C10]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="font-serif-display mt-2 text-lg font-bold text-[#F4EFE6]">{entry.word}</div>
                <div className="font-mono text-[11px] text-[#C8A253]">{entry.phonetic}</div>
                <div className="mt-2 text-xs font-semibold text-[#E8E2D5]">{entry.meaning}</div>
                {entry.literal && (
                  <div className="mt-1 text-[11px] text-[#9E9A90]">Roots: {entry.literal}</div>
                )}
              </div>
              <div className="mt-3 border-t border-[#1C202E] pt-2 text-[10px] text-[#7E7B73]">
                Source: {entry.source}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
