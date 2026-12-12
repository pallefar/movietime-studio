"use client";

import { useState } from "react";
import Link from "next/link";
import { LORE_TRIVIA } from "@/lib/games-data";
import { ViralShareBar } from "@/components/ViralShareBar";
import { Award, CheckCircle2, XCircle, RotateCcw } from "lucide-react";

function getRank(score: number): { title: string; badge: string } {
  if (score === 10) return { title: "Loremaster of Valinor", badge: "👑 Perfect 10/10 · Elder Days Sovereign" };
  if (score >= 8) return { title: "High Chronicler of Rivendell", badge: "✦ Master of The Silmarillion & Letters" };
  if (score >= 6) return { title: "Ranger of the North", badge: "⚔ Deep First Age Knowledge" };
  if (score >= 4) return { title: "Traveler of Eriador", badge: "🌿 Rising Lore Explorer" };
  return { title: "Shire Bounder", badge: "📖 Time to Binge Parts 1–4!" };
}

export function LoreTriviaGame() {
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const [finished, setFinished] = useState(false);

  const q = LORE_TRIVIA[idx];
  const score = results.filter(Boolean).length;

  const pick = (optIdx: number) => {
    if (selected !== null) return;
    setSelected(optIdx);
    setResults((prev) => [...prev, optIdx === q.answer]);
  };

  const next = () => {
    if (idx + 1 < LORE_TRIVIA.length) {
      setIdx(idx + 1);
      setSelected(null);
    } else {
      setFinished(true);
    }
  };

  const restart = () => {
    setIdx(0);
    setSelected(null);
    setResults([]);
    setFinished(false);
  };

  const rank = getRank(score);
  const emojiBar = results.map((ok) => (ok ? "🟩" : "🟥")).join("");
  const shareGrid = `Chronicles of Arda · Loremaster Trial (${score}/${LORE_TRIVIA.length})\nRank: ${rank.title}\n${emojiBar}`;

  return (
    <div className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C261D] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A15A]">
            <Award className="h-3.5 w-3.5" />
            10-Question Ranked Lore Challenge
          </div>
          <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F1E9DA]">
            The Loremaster of Valinor Trial
          </h3>
        </div>
        <div className="rounded-lg border border-[#352E22] bg-[#080706] px-3 py-1.5 text-xs font-bold text-[#E7CA88]">
          Score: {score} / {LORE_TRIVIA.length}
        </div>
      </div>

      {!finished ? (
        <div className="mt-6">
          <div className="flex items-center justify-between text-xs text-[#9A9080]">
            <span>
              Question <strong className="text-[#E7CA88]">{idx + 1}</strong> of {LORE_TRIVIA.length}
            </span>
            <span className="text-[11px] text-[#8A8070]">Source: {q.source}</span>
          </div>

          <h4 className="font-serif-display mt-4 text-xl font-bold leading-snug text-[#F1E9DA]">{q.q}</h4>

          <div className="mt-5 grid gap-2.5">
            {q.options.map((opt, optIdx) => {
              const isPicked = selected === optIdx;
              const isRight = optIdx === q.answer;
              let cls = "border-[#322B20] bg-[#16130F] text-[#DED9CE] hover:border-[#C8A15A]";
              if (selected !== null) {
                if (isRight) cls = "border-emerald-500 bg-emerald-500/20 text-emerald-100 font-semibold";
                else if (isPicked) cls = "border-red-500 bg-red-500/20 text-red-100";
                else cls = "border-[#222533] bg-[#100E0B] text-[#78746B]";
              }

              return (
                <button
                  key={optIdx}
                  type="button"
                  disabled={selected !== null}
                  onClick={() => pick(optIdx)}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${cls}`}
                >
                  <span>{opt}</span>
                  {selected !== null && isRight && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                  {selected !== null && isPicked && !isRight && <XCircle className="h-4 w-4 shrink-0 text-red-400" />}
                </button>
              );
            })}
          </div>

          {selected !== null && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#C8A15A]/40 bg-[#171410] p-4 animate-fade-up">
              <div className="max-w-xl text-xs leading-relaxed text-[#D8CEBC]">
                <strong className="text-[#E7CA88]">Canon Citation ({q.source}): </strong>
                {q.explanation}
              </div>
              <button
                type="button"
                onClick={next}
                className="rounded-xl bg-[#C8A15A] px-5 py-2 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
              >
                {idx + 1 < LORE_TRIVIA.length ? "Next Question →" : "Reveal My Rank →"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-5 animate-fade-up">
          <div className="rounded-2xl border border-[#C8A15A]/50 bg-gradient-to-br from-[#1C1812] to-[#100E0B] p-6">
            <div className="text-xs font-bold uppercase tracking-widest text-[#E7CA88]">{rank.badge}</div>
            <h4 className="font-serif-display mt-1 text-3xl font-bold text-[#F1E9DA]">
              {rank.title} — {score} / {LORE_TRIVIA.length}
            </h4>
            <div className="mt-3 text-lg tracking-widest">{emojiBar}</div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={restart}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#352E22] bg-[#16130F] px-4 py-2 text-xs font-semibold text-[#F1E9DA] hover:border-[#C8A15A]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Play Again
              </button>
              <Link
                href="/free-guide"
                className="rounded-xl bg-[#C8A15A] px-4 py-2 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
              >
                Claim Your Free 17-Page Collector&apos;s Art Book →
              </Link>
            </div>
          </div>

          <ViralShareBar
            title={`I scored ${score}/10 (${rank.title}) on the Chronicles of Arda Lore Trial!`}
            text={`Can you beat my Tolkien lore score?`}
            path="/games"
            emojiGrid={shareGrid}
          />
        </div>
      )}
    </div>
  );
}
