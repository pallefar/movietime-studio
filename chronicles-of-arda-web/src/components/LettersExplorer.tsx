"use client";

import { useMemo, useState } from "react";
import { TOLKIEN_LETTERS, type TolkienLetter } from "@/lib/canon-data";
import { Mail, Play, Search, Sparkles } from "lucide-react";

const THEMES: Array<"All" | TolkienLetter["theme"]> = [
  "All",
  "Creation & Theology",
  "Morgoth & Sauron",
  "Magic & The Rings",
  "Elves, Wizards & Characters",
  "Myth & Writing",
];

export function LettersExplorer() {
  const [theme, setTheme] = useState<"All" | TolkienLetter["theme"]>("All");
  const [only2023, setOnly2023] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOLKIEN_LETTERS.filter((l) => {
      if (theme !== "All" && l.theme !== theme) return false;
      if (only2023 && !l.expanded2023) return false;
      if (
        q &&
        !`${l.number} ${l.title} ${l.recipient} ${l.summary} ${l.keyInsight} ${l.connectedBook}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [theme, only2023, query]);

  return (
    <div className="space-y-8">
      {/* Search & Filters */}
      <div className="rounded-2xl border border-[#252836] bg-[#12141B] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative w-full sm:w-96">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#8F8B82]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Letter #131, Gandalf, Balrog, Ring..."
              className="w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] py-2.5 pl-9 pr-3 text-xs text-[#F4EFE6] placeholder:text-[#767268] focus:border-[#C8A253] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setOnly2023((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              only2023
                ? "border-[#E8C97A] bg-[#C8A253] text-[#0B0C10]"
                : "border-[#C8A253]/40 bg-[#181B26] text-[#E8C97A] hover:bg-[#23283A]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            2023 Expanded Edition Highlights Only
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {THEMES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTheme(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                theme === t
                  ? "bg-[#C8A253] text-[#0B0C10]"
                  : "border border-[#2C3042] bg-[#161923] text-[#CFCAC0] hover:border-[#C8A253]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Letters Cards */}
      <div className="grid gap-5 md:grid-cols-2">
        {filtered.map((letter) => (
          <article
            key={letter.number}
            className="flex flex-col justify-between rounded-2xl border border-[#252836] bg-[#12141B] p-6 transition hover:border-[#C8A253]/70"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <span className="rounded-lg bg-[#C8A253]/20 px-2.5 py-1 font-serif-display text-xs font-bold text-[#E8C97A]">
                    {letter.number}
                  </span>
                  <span className="text-xs text-[#9E9A90]">{letter.year}</span>
                </div>
                {letter.expanded2023 && (
                  <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    2023 Expanded
                  </span>
                )}
              </div>

              <div className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-[#C8A253]">
                {letter.theme} · To {letter.recipient}
              </div>

              <h3 className="font-serif-display mt-2 text-xl font-bold leading-snug text-[#F4EFE6]">
                {letter.title}
              </h3>

              <p className="mt-3 text-sm leading-relaxed text-[#CFCAC0]">{letter.summary}</p>

              <div className="mt-4 rounded-xl border border-[#C8A253]/30 bg-[#0D0F16] p-3.5 text-xs leading-relaxed text-[#E8E2D5]">
                <div className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[#E8C97A]">
                  <Mail className="h-3.5 w-3.5" /> Key Scholarly Takeaway
                </div>
                <p className="mt-1">{letter.keyInsight}</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#202330] pt-4 text-xs">
              <span className="text-[#9E9A90]">
                Connected: <strong className="text-[#D6D1C6]">{letter.connectedBook}</strong>
              </span>
              {letter.youtubeUrl && (
                <a
                  href={letter.youtubeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C8A253] px-3 py-1.5 font-bold text-[#0B0C10] transition hover:bg-[#E8C97A]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Watch Video
                </a>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
