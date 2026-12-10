"use client";

import { useEffect, useMemo, useState } from "react";
import { TOLKIEN_BOOKS, READING_TRACKS, type BookCategory } from "@/lib/canon-data";
import { BookOpen, CheckCircle2, Circle, ExternalLink, Play, Search, Sparkles } from "lucide-react";

const CATEGORIES: Array<"All" | BookCategory> = [
  "All",
  "Core Lifetime",
  "Major Posthumous",
  "History of Middle-earth",
  "Letters & Later Compilations",
];

const STORAGE_KEY = "coa_read_books_v1";

export function CanonExplorer() {
  const [selectedTrack, setSelectedTrack] = useState<string>("first-timer");
  const [category, setCategory] = useState<"All" | BookCategory>("All");
  const [difficulty, setDifficulty] = useState<string>("All");
  const [query, setQuery] = useState("");
  const [readIds, setReadIds] = useState<string[]>([]);
  const [vibe, setVibe] = useState<"movies" | "silmarillion" | "scholar">("movies");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setReadIds(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const toggleRead = (id: string) => {
    setReadIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const track = READING_TRACKS.find((t) => t.id === selectedTrack) || READING_TRACKS[0];
  const bookMap = useMemo(() => new Map(TOLKIEN_BOOKS.map((b) => [b.id, b])), []);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOLKIEN_BOOKS.filter((b) => {
      if (category !== "All" && b.category !== category) return false;
      if (difficulty !== "All" && b.difficulty !== difficulty) return false;
      if (q && !`${b.title} ${b.summary} ${b.age} ${b.editor}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => a.chronoOrder - b.chronoOrder);
  }, [category, difficulty, query]);

  const pct = Math.round((readIds.length / TOLKIEN_BOOKS.length) * 100);

  return (
    <div className="space-y-12">
      {/* Instant "Where Should I Start?" Recommender */}
      <section className="rounded-2xl border border-[#2C261D] bg-gradient-to-br from-[#16130F] to-[#0F0D0A] p-6 shadow-xl">
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
          10-Second Starting Point Finder
        </div>
        <h2 className="font-serif-display mt-1 text-2xl font-bold text-[#F1E9DA]">
          Not Sure Which Tolkien Book to Read Next?
        </h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            { id: "movies" as const, label: "I've only seen the LOTR movies" },
            { id: "silmarillion" as const, label: "I read LOTR — ready for The Silmarillion!" },
            { id: "scholar" as const, label: "I've read The Silmarillion — go deeper!" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setVibe(opt.id)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                vibe === opt.id
                  ? "border-[#E7CA88] bg-[#C8A15A] text-[#080706]"
                  : "border-[#352E22] bg-[#14110D] text-[#D0C6B4] hover:border-[#C8A15A]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-[#C8A15A]/35 bg-[#080706]/80 p-4 text-xs leading-relaxed text-[#D8CEBC]">
          {vibe === "movies" && (
            <div>
              <strong className="text-[#E7CA88]">Best Next Step:</strong> Start with <strong>The Hobbit</strong> →{" "}
              <strong>The Lord of the Rings</strong>, while watching our free{" "}
              <a href="https://youtu.be/miHy96FETiU" target="_blank" rel="noreferrer" className="font-bold text-[#E7CA88] underline">
                Gandalf&apos;s True Origin Bridge Video
              </a>{" "}
              and <strong>Part 1A</strong> to unlock the hidden mythic backstory behind the films!
            </div>
          )}
          {vibe === "silmarillion" && (
            <div>
              <strong className="text-[#E7CA88]">Best Next Step:</strong> Read <strong>The Silmarillion</strong> alongside
              Parts 1A–3C of our Illustrated Series, then pause at Chapter XXI to read the novel-length{" "}
              <strong>The Children of Húrin</strong> for maximum emotional impact!
            </div>
          )}
          {vibe === "scholar" && (
            <div>
              <strong className="text-[#E7CA88]">Best Next Step:</strong> Dive into <strong>Unfinished Tales</strong>,{" "}
              <strong>HoME Vol. 10 (Morgoth&apos;s Ring)</strong>, <strong>The Nature of Middle-earth</strong> (2021),
              and the <strong>2023 Revised &amp; Expanded Letters</strong>!
            </div>
          )}
        </div>
      </section>

      {/* Personal Reading Progress Tracker */}
      <section className="rounded-2xl border border-[#C8A15A]/40 bg-[#110F0C] p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
              Your Personal Tolkien Scholar Tracker (Saved Automatically)
            </div>
            <h2 className="font-serif-display mt-1 text-2xl font-bold text-[#F1E9DA]">
              {readIds.length} of {TOLKIEN_BOOKS.length} Legendarium Volumes Read ({pct}%)
            </h2>
          </div>
          <div className="text-xs text-[#9A9080]">
            Click the checkmark on any book below to track your journey across Arda.
          </div>
        </div>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-[#221D16]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#C8A15A] to-[#E7CA88] transition-all duration-300"
            style={{ width: `${Math.max(pct, 2)}%` }}
          />
        </div>
      </section>

      {/* Interactive Reading Order Builder */}
      <section className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6 shadow-xl">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
          <Sparkles className="h-3.5 w-3.5" /> Interactive Reading Order Builder
        </div>
        <h2 className="font-serif-display mt-1 text-2xl font-bold text-[#F1E9DA]">
          Choose Your Optimal Tolkien Reading Path
        </h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {READING_TRACKS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTrack(t.id)}
              className={`rounded-xl border p-4 text-left transition ${
                selectedTrack === t.id
                  ? "border-[#E7CA88] bg-[#C8A15A]/15 text-[#FFF6DB]"
                  : "border-[#2C261D] bg-[#16130F] text-[#B6AC9A] hover:border-[#C8A15A]/60"
              }`}
            >
              <div className="font-serif-display text-sm font-bold">{t.name}</div>
              <div className="mt-1 text-[11px] text-[#9E9A90]">{t.bookIds.length} books</div>
            </button>
          ))}
        </div>

        <p className="mt-4 text-sm text-[#D0C6B4]">{track.tagline}</p>

        <ol className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {track.bookIds.slice(0, 12).map((id, idx) => {
            const b = bookMap.get(id);
            if (!b) return null;
            const isRead = readIds.includes(b.id);
            return (
              <li
                key={b.id}
                className="flex items-start gap-3 rounded-xl border border-[#2C261D] bg-[#0C0A08] p-3"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C8A15A]/20 text-xs font-bold text-[#E7CA88]">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-serif-display text-xs font-bold text-[#F1E9DA]">{b.title}</div>
                  <div className="text-[11px] text-[#8A8070]">
                    {b.year} · {b.age}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleRead(b.id)}
                  aria-label={`Mark ${b.title} as read`}
                  className="shrink-0 text-[#C8A15A] hover:scale-110 transition"
                >
                  {isRead ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <Circle className="h-4 w-4 text-[#55596B]" />}
                </button>
              </li>
            );
          })}
        </ol>
        {track.bookIds.length > 12 && (
          <div className="mt-3 text-xs text-[#8A8070]">
            Showing first 12 of {track.bookIds.length} volumes in this track — browse the full searchable 26-book archive below!
          </div>
        )}
      </section>

      {/* Full Searchable 25-Book Archive */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
              <BookOpen className="h-3.5 w-3.5" /> Complete 26-Volume Bibliography
            </div>
            <h2 className="font-serif-display mt-1 text-3xl font-bold text-[#F1E9DA]">
              Every Middle-earth Book &amp; Volume of The History of Middle-earth
            </h2>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#8A8070]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search books, ages, topics..."
              className="w-full rounded-xl border border-[#352E22] bg-[#110F0C] py-2.5 pl-9 pr-3 text-xs text-[#F1E9DA] placeholder:text-[#767268] focus:border-[#C8A15A] focus:outline-none"
            />
          </div>
        </div>

        {/* Category & Difficulty Filter Pills */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  category === c
                    ? "bg-[#C8A15A] text-[#080706]"
                    : "border border-[#352E22] bg-[#110F0C] text-[#D0C6B4] hover:border-[#C8A15A]"
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            {(["All", "Accessible", "Intermediate", "Scholarly"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDifficulty(d)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  difficulty === d
                    ? "bg-[#2C261D] text-[#E7CA88] border border-[#C8A15A]/60"
                    : "text-[#8A8070] hover:text-[#F1E9DA]"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        {/* Book Grid */}
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {filteredBooks.map((book) => {
            const isRead = readIds.includes(book.id);
            const diffBadge =
              book.difficulty === "Accessible"
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : book.difficulty === "Intermediate"
                  ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                  : "bg-sky-500/15 text-sky-300 border-sky-500/30";

            return (
              <article
                key={book.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                  isRead
                    ? "border-emerald-500/40 bg-[#12181B]"
                    : "border-[#2C261D] bg-[#110F0C] hover:border-[#C8A15A]/60"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-[#C8A15A]">{book.category}</span>
                      <span className="text-[#6F6C65]">·</span>
                      <span className="text-[#9E9A90]">{book.year}</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${diffBadge}`}>
                        {book.difficulty}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleRead(book.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#352E22] bg-[#0C0A08] px-2.5 py-1 text-[11px] font-semibold text-[#D8CEBC] hover:border-[#C8A15A]"
                    >
                      {isRead ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Read
                        </>
                      ) : (
                        <>
                          <Circle className="h-3.5 w-3.5 text-[#757168]" /> Mark Read
                        </>
                      )}
                    </button>
                  </div>

                  <h3 className="font-serif-display mt-3 text-xl font-bold text-[#F1E9DA]">{book.title}</h3>
                  <div className="mt-1 text-xs text-[#9E9A90]">
                    Era: <span className="text-[#E7CA88]">{book.age}</span> · Edited/Authored by {book.editor}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[#D0C6B4]">{book.summary}</p>
                  <p className="mt-2.5 rounded-lg bg-[#0C0A08] px-3 py-2 text-xs text-[#B6AC9A]">
                    <strong className="text-[#E7CA88]">Why read it: </strong>
                    {book.whyRead}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[#241F18] pt-4">
                  <a
                    href={`https://www.amazon.com/s?k=${book.amazonQuery}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8A15A]/50 bg-[#1B1711] px-3 py-1.5 text-xs font-semibold text-[#E7CA88] transition hover:bg-[#2C261D]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Find Illustrated Edition
                  </a>
                  {book.youtubeUrl && (
                    <a
                      href={book.youtubeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#C8A15A] px-3 py-1.5 text-xs font-bold text-[#080706] transition hover:bg-[#E7CA88]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> {book.youtubeLabel || "Watch Episode"}
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
