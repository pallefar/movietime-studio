"use client";

import { useState } from "react";
import { HOUSE_QUIZ_QUESTIONS, HOUSE_RESULTS } from "@/lib/games-data";
import { ViralShareBar } from "@/components/ViralShareBar";
import { Shield, RotateCcw, Play, ShoppingBag } from "lucide-react";

export function HouseQuizGame() {
  const [step, setStep] = useState(0);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [winnerId, setWinnerId] = useState<string | null>(null);

  const choose = (house: string) => {
    const updated = { ...scores, [house]: (scores[house] || 0) + 1 };
    setScores(updated);
    if (step + 1 < HOUSE_QUIZ_QUESTIONS.length) {
      setStep(step + 1);
    } else {
      const sorted = Object.entries(updated).sort((a, b) => b[1] - a[1]);
      setWinnerId(sorted[0]?.[0] || "fingolfin");
    }
  };

  const restart = () => {
    setStep(0);
    setScores({});
    setWinnerId(null);
  };

  const result = winnerId ? HOUSE_RESULTS[winnerId] : null;
  const current = HOUSE_QUIZ_QUESTIONS[step];

  return (
    <div className="rounded-2xl border border-[#252836] bg-[#12141B] p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252836] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <Shield className="h-3.5 w-3.5" />
            Interactive Personality Trial
          </div>
          <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F4EFE6]">
            Which Great House of Arda Do You Belong To?
          </h3>
        </div>
        {result && (
          <button
            type="button"
            onClick={restart}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3042] px-3 py-1.5 text-xs font-semibold text-[#D6D1C6] hover:border-[#C8A253]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retake Trial
          </button>
        )}
      </div>

      {!result ? (
        <div className="mt-6">
          <div className="flex items-center justify-between text-xs text-[#A6A298]">
            <span>
              Dilemma <strong className="text-[#E8C97A]">{step + 1}</strong> of {HOUSE_QUIZ_QUESTIONS.length}
            </span>
            <span>{Math.round(((step + 1) / HOUSE_QUIZ_QUESTIONS.length) * 100)}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#1C202E]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#C8A253] to-[#E8C97A] transition-all duration-300"
              style={{ width: `${((step + 1) / HOUSE_QUIZ_QUESTIONS.length) * 100}%` }}
            />
          </div>

          <h4 className="font-serif-display mt-6 text-xl font-bold leading-snug text-[#F4EFE6]">
            {current.q}
          </h4>

          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {current.choices.map((c, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => choose(c.house)}
                className="group rounded-xl border border-[#2A2E3F] bg-[#161924] p-4 text-left text-sm leading-relaxed text-[#DED9CE] transition hover:border-[#C8A253] hover:bg-[#1E2232] hover:text-[#FFF6DB]"
              >
                <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#C8A253]/40 bg-[#0B0C10] text-xs font-bold text-[#E8C97A] group-hover:bg-[#C8A253] group-hover:text-[#0B0C10]">
                  {String.fromCharCode(65 + idx)}
                </span>
                {c.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-6 animate-fade-up">
          <div
            className="rounded-2xl border p-6"
            style={{
              borderColor: `${result.color}80`,
              background: `linear-gradient(135deg, ${result.color}18 0%, #12141B 70%)`,
            }}
          >
            <div className="text-xs font-bold uppercase tracking-widest" style={{ color: result.color }}>
              ✦ Your Chosen Allegiance
            </div>
            <h4 className="font-serif-display mt-1 text-3xl font-bold text-[#F4EFE6]">{result.name}</h4>
            <div className="mt-1 text-sm font-semibold text-[#E8C97A]">{result.motto}</div>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#D8D3C8]">{result.desc}</p>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {/* Matched YouTube Episode */}
              <a
                href={`https://youtu.be/${result.youtubeId}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-xl border border-[#2C3042] bg-[#0B0C10]/85 p-3.5 transition hover:border-[#C8A253]"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600/20 text-red-400">
                  <Play className="h-5 w-5 fill-current" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A253]">
                    Watch Your House&apos;s Story
                  </div>
                  <div className="text-sm font-bold text-[#F4EFE6]">{result.youtubeLabel} →</div>
                </div>
              </a>

              {/* Matched Shopify Merch */}
              <a
                href={result.merchUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-xl border border-[#C8A253]/50 bg-[#0B0C10]/85 p-3.5 transition hover:bg-[#171A26]"
              >
                <img
                  src={result.merchImage}
                  alt={result.merchTitle}
                  className="h-12 w-12 shrink-0 rounded-lg border border-[#2C3042] object-cover"
                />
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#E8C97A]">
                    <ShoppingBag className="h-3 w-3" /> Official House Relic
                  </div>
                  <div className="truncate text-sm font-bold text-[#F4EFE6]">{result.merchTitle}</div>
                </div>
              </a>
            </div>
          </div>

          <ViralShareBar
            title={`I belong to ${result.name} — Chronicles of Arda`}
            text={`I took the Chronicles of Arda trial and unlocked ${result.name} (${result.motto})! Which Great House of Tolkien's First Age are you?`}
            path="/games"
          />
        </div>
      )}
    </div>
  );
}
