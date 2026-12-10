"use client";

import { useMemo, useState } from "react";
import { ARDADLE_POOL, type ArdaDleChar } from "@/lib/games-data";
import { ViralShareBar } from "@/components/ViralShareBar";
import { Sparkles, RotateCcw, Lightbulb, Trophy } from "lucide-react";

const MAX_TRIES = 6;

const AGE_RANK: Record<ArdaDleChar["age"], number> = {
  "Before Time": 0,
  "Years of the Trees": 1,
  "First Age": 2,
  "Second Age": 3,
  "Third Age": 4,
};

function getDailyIndex(): { dayNum: number; idx: number } {
  const epoch = new Date("2026-01-01T00:00:00Z").getTime();
  const dayNum = Math.max(1, Math.floor((Date.now() - epoch) / 86400000));
  return { dayNum, idx: dayNum % ARDADLE_POOL.length };
}

export function ArdaDleGame() {
  const daily = useMemo(() => getDailyIndex(), []);
  const [practiceTarget, setPracticeTarget] = useState<ArdaDleChar | null>(null);
  const target = practiceTarget || ARDADLE_POOL[daily.idx];

  const [guesses, setGuesses] = useState<ArdaDleChar[]>([]);
  const [query, setQuery] = useState("");
  const [showHint, setShowHint] = useState(false);

  const won = guesses.some((g) => g.id === target.id);
  const lost = !won && guesses.length >= MAX_TRIES;
  const gameOver = won || lost;

  const available = useMemo(() => {
    const guessedIds = new Set(guesses.map((g) => g.id));
    const q = query.trim().toLowerCase();
    return ARDADLE_POOL.filter(
      (c) => !guessedIds.has(c.id) && (!q || c.name.toLowerCase().includes(q) || c.order.toLowerCase().includes(q))
    );
  }, [guesses, query]);

  const submitGuess = (char: ArdaDleChar) => {
    if (gameOver) return;
    setGuesses((prev) => [...prev, char]);
    setQuery("");
  };

  const startPractice = () => {
    const others = ARDADLE_POOL.filter((c) => c.id !== target.id);
    const next = others[Math.floor(Math.random() * others.length)];
    setPracticeTarget(next);
    setGuesses([]);
    setQuery("");
    setShowHint(false);
  };

  const resetDaily = () => {
    setPracticeTarget(null);
    setGuesses([]);
    setQuery("");
    setShowHint(false);
  };

  const emojiGrid = useMemo(() => {
    const header = practiceTarget
      ? `Chronicles of Arda · Arda-dle Practice (${won ? guesses.length : "X"}/${MAX_TRIES})`
      : `Chronicles of Arda · Arda-dle #${daily.dayNum} (${won ? guesses.length : "X"}/${MAX_TRIES})`;
    const rows = guesses.map((g) => {
      const cells = [
        g.order === target.order ? "🟩" : "⬛",
        g.age === target.age ? "🟩" : "⬛",
        g.realm === target.realm ? "🟩" : "⬛",
        g.alignment === target.alignment ? "🟩" : "⬛",
      ];
      return cells.join("");
    });
    return [header, ...rows].join("\n");
  }, [guesses, target, won, daily.dayNum, practiceTarget]);

  return (
    <div className="rounded-2xl border border-[#252836] bg-[#12141B] p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252836] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <Sparkles className="h-3.5 w-3.5" />
            {practiceTarget ? "Endless Practice Mode" : `Daily Tolkien Puzzle #${daily.dayNum}`}
          </div>
          <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F4EFE6]">
            Arda-dle · Guess the Legendarium Figure
          </h3>
          <p className="mt-1 text-xs text-[#A6A298]">
            Deduce today&apos;s secret figure from Tolkien&apos;s universe in {MAX_TRIES} tries using Order, Era, Realm &amp; Alignment clues.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {practiceTarget && (
            <button
              type="button"
              onClick={resetDaily}
              className="rounded-lg border border-[#2C3042] px-3 py-1.5 text-xs font-semibold text-[#D6D1C6] hover:border-[#C8A253]"
            >
              Back to Daily
            </button>
          )}
          <button
            type="button"
            onClick={startPractice}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8A253]/50 bg-[#1B1E2A] px-3 py-1.5 text-xs font-semibold text-[#E8C97A] hover:bg-[#252A3C]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Random Figure
          </button>
        </div>
      </div>

      {/* Picker */}
      {!gameOver && (
        <div className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#BEB9AF]">
            <span>
              Attempt <strong className="text-[#E8C97A]">{guesses.length + 1}</strong> of {MAX_TRIES}
            </span>
            {guesses.length >= 2 && !showHint && (
              <button
                type="button"
                onClick={() => setShowHint(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#E8C97A] hover:underline"
              >
                <Lightbulb className="h-3.5 w-3.5" /> Unlock Lore Hint
              </button>
            )}
          </div>

          {showHint && (
            <div className="mt-2 rounded-xl border border-[#C8A253]/40 bg-[#C8A253]/10 px-3.5 py-2 text-xs text-[#FFF2C9]">
              ✦ <strong>Lore Hint:</strong> {target.hint}
            </div>
          )}

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by character name or order (e.g., Fëanor, Vala, Maia, Galadriel)..."
            className="mt-3 w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] px-4 py-2.5 text-sm text-[#F4EFE6] placeholder:text-[#767268] focus:border-[#C8A253] focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap gap-2">
            {available.map((char) => (
              <button
                key={char.id}
                type="button"
                onClick={() => submitGuess(char)}
                className="rounded-lg border border-[#2C3042] bg-[#161923] px-3 py-1.5 text-xs font-semibold text-[#E8E2D5] transition hover:border-[#C8A253] hover:bg-[#1E2230] hover:text-[#E8C97A]"
              >
                {char.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Guess Grid */}
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[540px] border-separate border-spacing-y-2 text-left text-xs">
          <thead>
            <tr className="text-[11px] uppercase tracking-wider text-[#8F8B82]">
              <th className="px-3 py-1">Figure</th>
              <th className="px-3 py-1">Order</th>
              <th className="px-3 py-1">Origin Era</th>
              <th className="px-3 py-1">Primary Realm</th>
              <th className="px-3 py-1">Alignment</th>
            </tr>
          </thead>
          <tbody>
            {guesses.map((g) => {
              const cell = (match: boolean) =>
                match
                  ? "border-emerald-500/70 bg-emerald-500/20 text-emerald-200 font-bold"
                  : "border-[#2A2E3E] bg-[#151822] text-[#A6A298]";

              return (
                <tr key={g.id} className="animate-fade-up">
                  <td className="rounded-l-xl border border-r-0 border-[#252836] bg-[#181B26] px-3 py-2.5 font-serif-display font-bold text-[#F4EFE6]">
                    {g.name}
                  </td>
                  <td className={`border px-3 py-2.5 ${cell(g.order === target.order)}`}>{g.order}</td>
                  <td className={`border px-3 py-2.5 ${cell(g.age === target.age)}`}>
                    {g.age}
                    {g.age !== target.age && (
                      <span className="ml-1 font-bold text-[#E8C97A]">
                        {AGE_RANK[g.age] < AGE_RANK[target.age] ? "↑ Later" : "↓ Earlier"}
                      </span>
                    )}
                  </td>
                  <td className={`border px-3 py-2.5 ${cell(g.realm === target.realm)}`}>{g.realm}</td>
                  <td className={`rounded-r-xl border px-3 py-2.5 ${cell(g.alignment === target.alignment)}`}>
                    {g.alignment}
                  </td>
                </tr>
              );
            })}
            {guesses.length === 0 && (
              <tr>
                <td colSpan={5} className="rounded-xl border border-dashed border-[#2A2E3E] py-6 text-center text-xs text-[#7E7B73]">
                  Pick your first Legendarium figure above to reveal emerald matches!
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* End Banner + Viral Share Grid */}
      {gameOver && (
        <div className="mt-6 space-y-4 rounded-2xl border border-[#C8A253]/50 bg-[#171A25] p-5 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-emerald-400">
                <Trophy className="h-4 w-4" />
                {won ? `Solved in ${guesses.length} / ${MAX_TRIES}!` : "The Shadow Claims This Round"}
              </div>
              <h4 className="font-serif-display mt-1 text-2xl font-bold text-[#E8C97A]">{target.name}</h4>
              <p className="mt-1 text-xs text-[#D6D1C6]">
                {target.hint} · Iconic Relic: <strong className="text-[#F4EFE6]">{target.relic}</strong>
              </p>
            </div>
            <pre className="rounded-xl border border-[#2C3042] bg-[#0B0C10] px-4 py-2.5 text-xs leading-relaxed text-[#F4EFE6]">
              {emojiGrid}
            </pre>
          </div>

          <ViralShareBar
            title="Play Arda-dle — Daily Tolkien Legendarium Puzzle"
            text={`Can you beat my Arda-dle score?`}
            path="/games"
            emojiGrid={emojiGrid}
          />
        </div>
      )}
    </div>
  );
}
