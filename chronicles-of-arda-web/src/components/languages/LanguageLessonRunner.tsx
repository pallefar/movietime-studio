"use client";

import { useMemo, useState } from "react";
import type { ArdaLanguage, LanguageUnit } from "@/lib/languages-data";
import { ViralShareBar } from "@/components/ViralShareBar";
import {
  Heart,
  Volume2,
  VolumeX,
  CheckCircle2,
  XCircle,
  Trophy,
  RotateCcw,
  Sparkles,
  ArrowLeft,
  Flame,
} from "lucide-react";

interface Props {
  language: ArdaLanguage;
  unit: LanguageUnit;
  onComplete: (xpEarned: number, unitId: string) => void;
  onExit: () => void;
}

function playTone(kind: "correct" | "wrong" | "fanfare", muted: boolean) {
  if (muted || typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const notes =
      kind === "correct"
        ? [523.25, 659.25, 783.99]
        : kind === "wrong"
          ? [220, 196]
          : [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === "wrong" ? "triangle" : "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  } catch {
    // ignore audio autoplay restrictions
  }
}

function speakText(text: string, slow = false) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = slow ? 0.58 : 0.88;
  u.pitch = 0.95;
  window.speechSynthesis.speak(u);
}

export function LanguageLessonRunner({ language, unit, onComplete, onExit }: Props) {
  const [idx, setIdx] = useState(0);
  const [hearts, setHearts] = useState(5);
  const [xp, setXp] = useState(0);
  const [combo, setCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [muted, setMuted] = useState(false);

  // Per-question interaction state
  const [pickedOpt, setPickedOpt] = useState<number | null>(null);
  const [builtTokens, setBuiltTokens] = useState<string[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedLefts, setMatchedLefts] = useState<string[]>([]);
  const [wrongPairFlash, setWrongPairFlash] = useState<string | null>(null);

  const [status, setStatus] = useState<"idle" | "correct" | "wrong">("idle");
  const [finished, setFinished] = useState(false);

  const ex = unit.exercises[idx];

  const shuffledRightPairs = useMemo(() => {
    if (!ex?.pairs) return [];
    const arr = [...ex.pairs];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (i * 5 + idx * 3) % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [ex, idx]);

  const resetQuestionState = () => {
    setPickedOpt(null);
    setBuiltTokens([]);
    setSelectedLeft(null);
    setMatchedLefts([]);
    setWrongPairFlash(null);
    setStatus("idle");
  };

  const handleCorrect = () => {
    const bonus = combo >= 2 ? 10 : 0;
    setXp((v) => v + 20 + bonus);
    setCombo((c) => c + 1);
    setCorrectCount((c) => c + 1);
    setStatus("correct");
    playTone("correct", muted);
  };

  const handleWrong = () => {
    setHearts((h) => Math.max(0, h - 1));
    setCombo(0);
    setStatus("wrong");
    playTone("wrong", muted);
  };

  const checkAnswer = () => {
    if (status !== "idle") return;
    if (ex.type === "multiple-choice" || ex.type === "listen-choice") {
      if (pickedOpt === null) return;
      if (pickedOpt === ex.correctOption) handleCorrect();
      else handleWrong();
    } else if (ex.type === "word-bank") {
      const target = (ex.correctTokens || []).join(" ");
      if (builtTokens.join(" ") === target) handleCorrect();
      else handleWrong();
    }
  };

  const handlePairRightClick = (rightVal: string) => {
    if (!selectedLeft || !ex.pairs || status !== "idle") return;
    const match = ex.pairs.find((p) => p.left === selectedLeft && p.right === rightVal);
    if (match) {
      const next = [...matchedLefts, selectedLeft];
      setMatchedLefts(next);
      setSelectedLeft(null);
      playTone("correct", muted);
      if (next.length === ex.pairs.length) {
        handleCorrect();
      }
    } else {
      setWrongPairFlash(rightVal);
      setHearts((h) => Math.max(0, h - 1));
      setCombo(0);
      playTone("wrong", muted);
      window.setTimeout(() => setWrongPairFlash(null), 500);
    }
  };

  const nextExercise = () => {
    if (idx + 1 < unit.exercises.length && hearts > 0) {
      setIdx(idx + 1);
      resetQuestionState();
    } else {
      const totalXp = xp + (hearts > 0 ? unit.xpReward : 0);
      setXp(totalXp);
      setFinished(true);
      playTone("fanfare", muted);
      if (hearts > 0) {
        onComplete(totalXp, unit.id);
      }
    }
  };

  const retryUnit = () => {
    setIdx(0);
    setHearts(5);
    setXp(0);
    setCombo(0);
    setCorrectCount(0);
    setFinished(false);
    resetQuestionState();
  };

  const accuracy = Math.round((correctCount / Math.max(unit.exercises.length, 1)) * 100);
  const progressPct = Math.round(((idx + (status !== "idle" ? 1 : 0)) / unit.exercises.length) * 100);

  if (finished) {
    const outOfHearts = hearts === 0;
    const shareGrid = `Chronicles of Arda · ${language.name} Academy\n${unit.title}\n${
      outOfHearts ? "💔 Out of Hearts" : `🏆 +${xp} XP · ${accuracy}% Accuracy · ${"❤️".repeat(hearts)}`
    }`;

    return (
      <div className="rounded-2xl border border-[#C8A15A]/50 bg-[#110F0C] p-6 md:p-8 shadow-2xl animate-fade-up">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#C8A15A]/20 text-[#E7CA88]">
            <Trophy className="h-9 w-9" />
          </div>
          <div className="mt-3 text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
            {outOfHearts ? "Take a Breath, Loremaster" : `${language.name} Unit Mastered!`}
          </div>
          <h3 className="font-serif-display mt-1 text-3xl font-bold text-[#F1E9DA]">
            {outOfHearts ? "Out of Hearts — Retry to Claim XP!" : `Mae Govannen! +${xp} XP Earned`}
          </h3>
          <p className="mt-2 text-sm text-[#B6AC9A]">
            {language.signaturePhrase} — <em>&ldquo;{language.signatureMeaning}&rdquo;</em>
          </p>

          <div className="mx-auto mt-6 grid max-w-md grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#2C261D] bg-[#0C0A08] p-3">
              <div className="font-serif-display text-2xl font-bold text-[#E7CA88]">+{xp}</div>
              <div className="text-[11px] text-[#8A8070]">Total XP</div>
            </div>
            <div className="rounded-xl border border-[#2C261D] bg-[#0C0A08] p-3">
              <div className="font-serif-display text-2xl font-bold text-emerald-400">{accuracy}%</div>
              <div className="text-[11px] text-[#8A8070]">Accuracy</div>
            </div>
            <div className="rounded-xl border border-[#2C261D] bg-[#0C0A08] p-3">
              <div className="font-serif-display text-2xl font-bold text-rose-400">{hearts}/5</div>
              <div className="text-[11px] text-[#8A8070]">Hearts Left</div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onExit}
              className="rounded-xl bg-[#C8A15A] px-6 py-2.5 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
            >
              Return to Language Path →
            </button>
            <button
              type="button"
              onClick={retryUnit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#352E22] bg-[#16130F] px-4 py-2.5 text-xs font-semibold text-[#F1E9DA] hover:border-[#C8A15A]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Practice Again
            </button>
          </div>
        </div>

        <div className="mt-6">
          <ViralShareBar
            title={`I just completed ${language.name} (${unit.title}) at Chronicles of Arda!`}
            text={`Learning Tolkien's ${language.name} on Chronicles of Arda's free interactive Language Academy:`}
            path="/languages"
            emojiGrid={shareGrid}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#C8A15A]/45 bg-[#110F0C] shadow-2xl">
      {/* Top Duolingo HUD */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C261D] bg-[#0C0A08] px-5 py-4">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A9080] hover:text-[#E7CA88]"
        >
          <ArrowLeft className="h-4 w-4" /> Exit Lesson
        </button>

        <div className="flex-1 min-w-[160px] max-w-md">
          <div className="h-3 overflow-hidden rounded-full bg-[#221D16]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.max(progressPct, 8)}%`, backgroundColor: language.accent }}
            />
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-1 font-bold text-amber-300">
              <Flame className="h-3.5 w-3.5" /> {combo}x Combo
            </span>
          )}
          <span className="font-bold text-[#E7CA88]">+{xp} XP</span>
          <div className="flex items-center gap-0.5" aria-label={`${hearts} hearts remaining`}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Heart
                key={i}
                className={`h-4 w-4 ${i < hearts ? "fill-rose-500 text-rose-500" : "text-[#352E22]"}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label="Toggle sound effects"
            className="rounded-lg border border-[#352E22] p-1.5 text-[#B6AC9A] hover:border-[#C8A15A]"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Exercise Stage */}
      <div className="p-6 md:p-8">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-[#C8A15A]">
          <span>
            {language.name} · {unit.title}
          </span>
          <span className="text-[#8A8070]">
            Challenge {idx + 1} / {unit.exercises.length}
          </span>
        </div>

        <h3 className="font-serif-display mt-3 text-2xl font-bold leading-snug text-[#F1E9DA]">{ex.prompt}</h3>

        {/* Audio & Phrase Card when present */}
        {ex.phrase && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#352E22] bg-[#080706] px-4 py-3.5">
            <div>
              <div className="font-serif-display text-xl font-bold" style={{ color: language.accent }}>
                &ldquo;{ex.phrase}&rdquo;
              </div>
              {ex.phonetic && <div className="mt-0.5 font-mono text-xs text-[#9A9080]">{ex.phonetic}</div>}
            </div>
            {ex.speech && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakText(ex.speech!, false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C8A15A] px-3 py-2 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Listen
                </button>
                <button
                  type="button"
                  onClick={() => speakText(ex.speech!, true)}
                  className="rounded-lg border border-[#352E22] bg-[#16130F] px-2.5 py-2 text-xs font-semibold text-[#D8CEBC] hover:border-[#C8A15A]"
                >
                  🐢 Slow
                </button>
              </div>
            )}
          </div>
        )}

        {/* TYPE 1 & 2: Multiple Choice / Listen Choice */}
        {(ex.type === "multiple-choice" || ex.type === "listen-choice") && ex.options && (
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            {ex.options.map((opt, optIdx) => {
              const selected = pickedOpt === optIdx;
              const isCorrect = optIdx === ex.correctOption;
              let cls = "border-[#322B20] bg-[#16130F] text-[#E8E2D5] hover:border-[#C8A15A]";
              if (status === "idle" && selected) {
                cls = "border-[#E7CA88] bg-[#C8A15A]/20 text-[#FFF6DB] font-semibold";
              } else if (status !== "idle") {
                if (isCorrect) cls = "border-emerald-500 bg-emerald-500/20 text-emerald-100 font-bold";
                else if (selected) cls = "border-rose-500 bg-rose-500/20 text-rose-100";
                else cls = "border-[#1F2330] bg-[#100E0B] text-[#6E6B64]";
              }

              return (
                <button
                  key={optIdx}
                  type="button"
                  disabled={status !== "idle"}
                  onClick={() => setPickedOpt(optIdx)}
                  className={`rounded-xl border px-4 py-3.5 text-left text-sm transition ${cls}`}
                >
                  <span className="mr-2.5 inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#352E22] bg-[#080706] text-xs font-bold text-[#E7CA88]">
                    {optIdx + 1}
                  </span>
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {/* TYPE 3: Word-Bank Sentence Builder */}
        {ex.type === "word-bank" && ex.wordBank && (
          <div className="mt-6 space-y-5">
            <div className="min-h-[68px] rounded-xl border-2 border-dashed border-[#383024] bg-[#080706] p-3.5">
              {builtTokens.length === 0 ? (
                <div className="py-2 text-center text-xs text-[#767268]">
                  Tap the golden word tiles below in order to forge the phrase...
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {builtTokens.map((tok, i) => (
                    <button
                      key={`${tok}-${i}`}
                      type="button"
                      disabled={status !== "idle"}
                      onClick={() => setBuiltTokens((prev) => prev.filter((_, idx2) => idx2 !== i))}
                      className="rounded-lg border border-[#E7CA88] bg-[#C8A15A]/20 px-3 py-1.5 font-serif-display text-sm font-bold text-[#FFF6DB] hover:bg-rose-500/20"
                    >
                      {tok}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5">
              {ex.wordBank.map((tok, i) => {
                const usedCount = builtTokens.filter((t) => t === tok).length;
                const totalInBank = ex.wordBank!.slice(0, i + 1).filter((t) => t === tok).length;
                const alreadyUsed = usedCount >= totalInBank;
                return (
                  <button
                    key={`${tok}-${i}`}
                    type="button"
                    disabled={alreadyUsed || status !== "idle"}
                    onClick={() => setBuiltTokens((prev) => [...prev, tok])}
                    className={`rounded-xl border px-3.5 py-2 font-serif-display text-sm font-bold transition ${
                      alreadyUsed
                        ? "border-[#241F18] bg-[#0E0C09] text-[#45495C]"
                        : "border-[#383024] bg-[#171410] text-[#F1E9DA] hover:border-[#C8A15A] hover:text-[#E7CA88]"
                    }`}
                  >
                    {tok}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TYPE 4: Match-the-Pairs Blitz */}
        {ex.type === "match-pairs" && ex.pairs && (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">{language.name}</div>
              {ex.pairs.map((p) => {
                const done = matchedLefts.includes(p.left);
                const active = selectedLeft === p.left;
                return (
                  <button
                    key={p.left}
                    type="button"
                    disabled={done}
                    onClick={() => setSelectedLeft(p.left)}
                    className={`w-full rounded-xl border px-4 py-3 text-left font-serif-display text-sm font-bold transition ${
                      done
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                        : active
                          ? "border-[#E7CA88] bg-[#C8A15A] text-[#080706]"
                          : "border-[#322B20] bg-[#16130F] text-[#F1E9DA] hover:border-[#C8A15A]"
                    }`}
                  >
                    {p.left}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9E9A90]">English Meaning</div>
              {shuffledRightPairs.map((p) => {
                const done = matchedLefts.includes(p.left);
                const flashing = wrongPairFlash === p.right;
                return (
                  <button
                    key={p.right}
                    type="button"
                    disabled={done || !selectedLeft}
                    onClick={() => handlePairRightClick(p.right)}
                    className={`w-full rounded-xl border px-4 py-3 text-left text-sm transition ${
                      done
                        ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200 font-semibold"
                        : flashing
                          ? "border-rose-500 bg-rose-500/25 text-rose-100"
                          : selectedLeft
                            ? "border-[#C8A15A]/50 bg-[#191510] text-[#F1E9DA] hover:bg-[#23283B]"
                            : "border-[#2C261D] bg-[#12151F] text-[#9E9A90]"
                    }`}
                  >
                    {p.right}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Action Bar / Feedback Banner */}
        <div className="mt-8 border-t border-[#2C261D] pt-5">
          {status === "idle" ? (
            <div className="flex items-center justify-between gap-4">
              <div className="text-xs text-[#8A8070]">
                {ex.type === "match-pairs"
                  ? "Tap a word on the left, then its matching meaning on the right."
                  : "Select your answer, then click Check."}
              </div>
              {ex.type !== "match-pairs" && (
                <button
                  type="button"
                  disabled={
                    (ex.type === "word-bank" && builtTokens.length === 0) ||
                    ((ex.type === "multiple-choice" || ex.type === "listen-choice") && pickedOpt === null)
                  }
                  onClick={checkAnswer}
                  className="rounded-xl bg-[#C8A15A] px-7 py-2.5 text-sm font-bold text-[#080706] transition hover:bg-[#E7CA88] disabled:opacity-40"
                >
                  Check Answer
                </button>
              )}
            </div>
          ) : (
            <div
              className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 animate-fade-up ${
                status === "correct"
                  ? "border-emerald-500/50 bg-emerald-500/15"
                  : "border-rose-500/50 bg-rose-500/15"
              }`}
            >
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-1.5 text-sm font-bold">
                  {status === "correct" ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span className="text-emerald-300">Brilliant! +20 XP</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 text-rose-400" />
                      <span className="text-rose-200">Not quite — here is the Tolkien philology note:</span>
                    </>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#E8E2D5]">
                  <Sparkles className="mr-1 inline h-3.5 w-3.5 text-[#E7CA88]" />
                  {ex.grammarNote}
                </p>
              </div>
              <button
                type="button"
                onClick={nextExercise}
                className="rounded-xl bg-[#C8A15A] px-6 py-2.5 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
              >
                {idx + 1 < unit.exercises.length && hearts > 0 ? "Continue →" : "Finish Lesson →"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
