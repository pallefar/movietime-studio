"use client";

import { useMemo, useState } from "react";
import { ViralShareBar } from "@/components/ViralShareBar";
import { Clock, RotateCcw, CheckCircle2, XCircle } from "lucide-react";

interface TimelineCard {
  id: string;
  order: number;
  title: string;
  date: string;
  age: string;
}

const DECKS: TimelineCard[][] = [
  [
    { id: "e1", order: 1, title: "The Music of the Ainur & First Discord of Melkor", date: "Before Time", age: "Ainulindalë" },
    { id: "e2", order: 2, title: "Aulë Secretly Crafts the Seven Fathers of the Dwarves", date: "YT ~1000", age: "Years of the Trees" },
    { id: "e3", order: 3, title: "The Firstborn Elves Awaken at Cuiviénen", date: "YT 1050", age: "Years of the Trees" },
    { id: "e4", order: 4, title: "Fëanor Forges the Three Silmarils in Valinor", date: "YT 1450", age: "Years of the Trees" },
    { id: "e5", order: 5, title: "Fingolfin Challenges Morgoth in Single Combat", date: "FA 456", age: "First Age" },
    { id: "e6", order: 6, title: "The Downfall & Drowning of Númenor", date: "SA 3319", age: "Second Age" },
  ],
  [
    { id: "b1", order: 1, title: "Melkor Topples the Two Lamps (Illuin & Ormal)", date: "VY 3450", age: "Years of the Lamps" },
    { id: "b2", order: 2, title: "Ungoliant & Melkor Poison Telperion and Laurelin", date: "YT 1495", age: "Years of the Trees" },
    { id: "b3", order: 3, title: "The Sun & Moon Rise and Mortal Men Awaken", date: "FA 1", age: "First Age" },
    { id: "b4", order: 4, title: "Beren & Lúthien Steal a Silmaril from Morgoth's Crown", date: "FA 466", age: "First Age" },
    { id: "b5", order: 5, title: "Sauron Forges the One Ring in Mount Doom", date: "SA 1600", age: "Second Age" },
    { id: "b6", order: 6, title: "Gandalf & the Five Wizards Arrive in Middle-earth", date: "TA ~1000", age: "Third Age" },
  ],
];

function deterministicShuffle(cards: TimelineCard[], seed: number): TimelineCard[] {
  const arr = [...cards];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (i * 7 + seed * 3) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function TimelineSorterGame() {
  const [deckIdx, setDeckIdx] = useState(0);
  const deck = DECKS[deckIdx];
  const shuffled = useMemo(() => deterministicShuffle(deck, deckIdx + 2), [deck, deckIdx]);

  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  const togglePick = (id: string) => {
    if (submitted) return;
    setPickedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const pickedCards = pickedIds.map((id) => deck.find((c) => c.id === id)!).filter(Boolean);
  const remainingCards = shuffled.filter((c) => !pickedIds.includes(c.id));

  const correctFlags = pickedCards.map((c, idx) => c.order === idx + 1);
  const score = correctFlags.filter(Boolean).length;

  const emojiGrid = `Chronicles of Arda · Order of the Ages (${score}/${deck.length})\n${correctFlags
    .map((ok) => (ok ? "🟩" : "🟥"))
    .join("")}`;

  const switchDeck = () => {
    setDeckIdx((d) => (d + 1) % DECKS.length);
    setPickedIds([]);
    setSubmitted(false);
  };

  const reset = () => {
    setPickedIds([]);
    setSubmitted(false);
  };

  return (
    <div className="rounded-2xl border border-[#252836] bg-[#12141B] p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252836] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <Clock className="h-3.5 w-3.5" />
            Chronology Challenge · Deck {deckIdx + 1} of {DECKS.length}
          </div>
          <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F4EFE6]">
            Order of the Ages — Sort History From Earliest to Latest
          </h3>
          <p className="mt-1 text-xs text-[#A6A298]">
            Click the 6 Tolkien events below in exact chronological order from earliest (#1) to latest (#6).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg border border-[#2C3042] px-3 py-1.5 text-xs font-semibold text-[#D6D1C6] hover:border-[#C8A253]"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={switchDeck}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8A253]/50 bg-[#1B1E2A] px-3 py-1.5 text-xs font-semibold text-[#E8C97A] hover:bg-[#252A3C]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Switch Event Deck
          </button>
        </div>
      </div>

      {/* Unpicked Pool */}
      {!submitted && remainingCards.length > 0 && (
        <div className="mt-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#9E9A90]">
            Click next earliest event ({remainingCards.length} remaining):
          </div>
          <div className="mt-2.5 grid gap-2.5 md:grid-cols-2">
            {remainingCards.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => togglePick(c.id)}
                className="rounded-xl border border-[#2A2E3F] bg-[#161924] p-3.5 text-left text-sm font-medium text-[#E8E2D5] transition hover:border-[#C8A253] hover:bg-[#1E2334]"
              >
                {c.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Your Chronological Sequence */}
      <div className="mt-6">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A253]">
            Your Timeline Sequence ({pickedCards.length} / {deck.length})
          </div>
          {!submitted && pickedCards.length === deck.length && (
            <button
              type="button"
              onClick={() => setSubmitted(true)}
              className="rounded-xl bg-[#C8A253] px-5 py-2 text-xs font-bold text-[#0B0C10] transition hover:bg-[#E8C97A]"
            >
              Lock In &amp; Check History →
            </button>
          )}
        </div>

        <ol className="mt-3 space-y-2">
          {pickedCards.map((c, idx) => {
            const ok = c.order === idx + 1;
            const style = !submitted
              ? "border-[#2C3042] bg-[#0D0F16]"
              : ok
                ? "border-emerald-500/70 bg-emerald-500/15"
                : "border-red-500/70 bg-red-500/15";

            return (
              <li
                key={c.id}
                onClick={() => !submitted && togglePick(c.id)}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm transition ${style} ${
                  !submitted ? "cursor-pointer hover:border-[#C8A253]" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C8A253]/20 text-xs font-bold text-[#E8C97A]">
                    {idx + 1}
                  </span>
                  <div>
                    <div className="font-medium text-[#F4EFE6]">{c.title}</div>
                    {submitted && (
                      <div className="text-[11px] text-[#BEB9AF]">
                        True Slot: <strong>#{c.order}</strong> · {c.date} ({c.age})
                      </div>
                    )}
                  </div>
                </div>
                {submitted ? (
                  ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                  )
                ) : (
                  <span className="text-[11px] text-[#7E7B73]">Click to undo</span>
                )}
              </li>
            );
          })}
          {pickedCards.length === 0 && (
            <li className="rounded-xl border border-dashed border-[#2A2E3E] py-6 text-center text-xs text-[#7E7B73]">
              Tap the earliest event above to begin assembling Arda&apos;s timeline.
            </li>
          )}
        </ol>
      </div>

      {submitted && (
        <div className="mt-6 space-y-4 rounded-2xl border border-[#C8A253]/50 bg-[#171A25] p-5 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-[#E8C97A]">
                Chronicle Accuracy: {score} / {deck.length}
              </div>
              <div className="font-serif-display mt-0.5 text-xl font-bold text-[#F4EFE6]">
                {score === deck.length
                  ? "Flawless Chronicler of the Elder Days!"
                  : score >= 4
                    ? "Strong Command of the Ages — Try Deck " + (((deckIdx + 1) % DECKS.length) + 1) + "!"
                    : "Review our Interactive Six Ages Scrubber & Retry!"}
              </div>
            </div>
            <button
              type="button"
              onClick={switchDeck}
              className="rounded-xl bg-[#C8A253] px-4 py-2 text-xs font-bold text-[#0B0C10] hover:bg-[#E8C97A]"
            >
              Play Next Event Deck →
            </button>
          </div>
          <ViralShareBar
            title="Order of the Ages — Tolkien Timeline Mini-Game"
            text="Can you sort Middle-earth's history from Ainulindalë to Mount Doom?"
            path="/games"
            emojiGrid={emojiGrid}
          />
        </div>
      )}
    </div>
  );
}
