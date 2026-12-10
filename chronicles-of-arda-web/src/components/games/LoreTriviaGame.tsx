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
  return { title: "Shire Bounder", badge: "📖 Time to Binge Parts 1–3!" };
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
    <div className="rounded-2xl border border-[#252836] bg-[#12141B] p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252836] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <Award className="h-3.5 w-3.5" />
            10-Question Ranked Lore Challenge
          </div>
          <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F4EFE6]">
            The Loremaster of Valinor Trial
          </h3>
        </div>
        <div className="rounded-lg border border-[#2C3042] bg-[#0B0C10] px-3 py-1.5 text-xs font-bold text-[#E8C97A]">
          Score: {score} / {LORE_TRIVIA.length}
        </div>
      </div>

      {!finished ? (
        <div className="mt-6">
          <div className="flex items-center justify-between text-xs text-[#A6A298]">
            <span>
              Question <strong className="text-[#E8C97A]">{idx + 1}</strong> of {LORE_TRIVIA.length}
            </span>
            <span className="text-[11px] text-[#8F8B82]">Source: {q.source}</span>
          </div>

          <h4 className="font-serif-display mt-4 text-xl font-bold leading-snug text-[#F4EFE6]">{q.q}</h4>

          <div className="mt-5 grid gap-2.5">
            {q.options.map((opt, optIdx) => {
              const isPicked = selected === optIdx;
              const isRight = optIdx === q.answer;
              let cls = "border-[#2A2E3F] bg-[#161924] text-[#DED9CE] hover:border-[#C8A253]";
              if (selected !== null) {
                if (isRight) cls = "border-emerald-500 bg-emerald-500/20 text-emerald-100 font-semibold";
                else if (isPicked) cls = "border-red-500 bg-red-500/20 text-red-100";
                else cls = "border-[#222533] bg-[#11131B] text-[#78746B]";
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
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#C8A253]/40 bg-[#171A26] p-4 animate-fade-up">
              <div className="max-w-xl text-xs leading-relaxed text-[#D8D3C8]">
                <strong className="text-[#E8C97A]">Canon Citation ({q.source}): </strong>
                {q.explanation}
              </div>
              <button
                type="button"
                onClick={next}
                className="rounded-xl bg-[#C8A253] px-5 py-2 text-xs font-bold text-[#0B0C10] hover:bg-[#E8C97A]"
              >
                {idx + 1 < LORE_TRIVIA.length ? "Next Question →" : "Reveal My Rank →"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-5 animate-fade-up">
          <div className="rounded-2xl border border-[#C8A253]/50 bg-gradient-to-br from-[#1B1F2E] to-[#11131B] p-6">
            <div className="text-xs font-bold uppercase tracking-widest text-[#E8C97A]">{rank.badge}</div>
            <h4 className="font-serif-display mt-1 text-3xl font-bold text-[#F4EFE6]">
              {rank.title} — {score} / {LORE_TRIVIA.length}
            </h4>
            <div className="mt-3 text-lg tracking-widest">{emojiBar}</div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={restart}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C3042] bg-[#161923] px-4 py-2 text-xs font-semibold text-[#F4EFE6] hover:border-[#C8A253]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Play Again
              </button>
              <Link
                href="/free-guide"
                className="rounded-xl bg-[#C8A253] px-4 py-2 text-xs font-bold text-[#0B0C10] hover:bg-[#E8C97A]"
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
