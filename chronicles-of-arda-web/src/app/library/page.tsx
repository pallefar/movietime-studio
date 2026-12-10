"use client";

import { useState } from "react";
import Link from "next/link";
import { BOOKS_AND_THEMES, SLEEP_MARATHON } from "@/lib/content";

export default function LibraryAndAcademyPage() {
  const [view, setView] = useState<"books" | "themes">("books");
  const [email, setEmail] = useState("");
  const [joinedCourse, setJoinedCourse] = useState<string | null>(null);

  const handleWaitlist = async (courseId: string) => {
    if (!email.includes("@")) return;
    await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, source: `course-waitlist:${courseId}` }),
    });
    setJoinedCourse(courseId);
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-16">
      {/* Two-Axis Discovery: Books vs Themes */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-bold tracking-widest text-[#C8A15A]">ORGANIZED FOR SEARCH &amp; BINGE-WATCHING</div>
          <h1 className="font-serif-display mt-2 text-4xl font-bold md:text-5xl">
            Browse by Book or Lore Theme
          </h1>
        </div>
        <div className="inline-flex rounded-full border border-[#352E22] bg-[#110F0C] p-1 text-xs">
          <button
            onClick={() => setView("books")}
            className={`rounded-full px-4 py-1.5 font-semibold ${view === "books" ? "bg-[#C8A15A] text-[#080706]" : "text-[#9A9080]"}`}
          >
            By Book &amp; Saga
          </button>
          <button
            onClick={() => setView("themes")}
            className={`rounded-full px-4 py-1.5 font-semibold ${view === "themes" ? "bg-[#C8A15A] text-[#080706]" : "text-[#9A9080]"}`}
          >
            By Search Theme
          </button>
        </div>
      </div>

      {view === "books" ? (
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {BOOKS_AND_THEMES.books.map((b) => (
            <div key={b.id} className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#E7CA88]">{b.parts}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${b.status === "Live" ? "bg-emerald-500/15 text-emerald-300" : "bg-[#1D202C] text-[#9A9080]"}`}>
                  {b.status}
                </span>
              </div>
              <h2 className="font-serif-display mt-2 text-2xl font-bold">{b.label}</h2>
              <p className="mt-2 text-sm text-[#D0C6B4]">{b.desc}</p>
              {b.youtubeId ? (
                <a href={`https://youtu.be/${b.youtubeId}`} target="_blank" rel="noreferrer" className="mt-4 inline-block text-xs font-semibold text-[#E7CA88] hover:underline">
                  Watch Book on YouTube →
                </a>
              ) : (
                <Link href="/free-guide" className="mt-4 inline-block text-xs font-semibold text-[#9A9080] hover:text-[#E7CA88]">
                  Get Notified on Release →
                </Link>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {BOOKS_AND_THEMES.themes.map((t) => (
            <a
              key={t.id}
              href={`https://youtu.be/${t.videoId}`}
              target="_blank"
              rel="noreferrer"
              className="group rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6 hover:border-[#C8A15A]"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">{t.tag}</div>
              <h2 className="font-serif-display mt-2 text-xl font-bold group-hover:text-[#E7CA88]">{t.name}</h2>
              <p className="mt-2 text-xs text-[#9A9080]">{t.query}</p>
              <div className="mt-4 text-xs font-semibold text-[#E7CA88]">Watch Theme Playlist →</div>
            </a>
          ))}
        </div>
      )}

      {/* 3-Hour Sleep & Study Marathon Spotlight */}
      <div className="mt-12 rounded-2xl border border-[#C8A15A]/40 bg-[#14110D] p-6 md:p-8">
        <div className="grid items-center gap-6 md:grid-cols-2">
          <div>
            <div className="text-xs font-bold tracking-widest text-[#E7CA88]">NEW · 3 HOURS · SOFT RAIN &amp; BRITISH NARRATOR</div>
            <h2 className="font-serif-display mt-2 text-2xl font-bold">{SLEEP_MARATHON.title}</h2>
            <p className="mt-2 text-sm text-[#D0C6B4]">{SLEEP_MARATHON.subtitle}</p>
            <a
              href={`https://youtu.be/${SLEEP_MARATHON.youtubeId}`}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-block rounded-xl bg-[#C8A15A] px-5 py-2.5 text-xs font-bold text-[#080706] hover:bg-[#E7CA88]"
            >
              Watch 3-Hour Marathon on YouTube →
            </a>
          </div>
          <div className="aspect-video overflow-hidden rounded-xl border border-[#2C261D] bg-black">
            <iframe
              className="h-full w-full"
              src={`https://www.youtube.com/embed/${SLEEP_MARATHON.youtubeId}`}
              title={SLEEP_MARATHON.title}
              allowFullScreen
            />
          </div>
        </div>
      </div>

      {/* Chronicles of Arda Academy — Future Courses */}
      <div id="academy" className="mt-20">
        <div className="text-xs font-bold tracking-widest text-[#C8A15A]">CHRONICLES OF ARDA ACADEMY · COMING SOON</div>
        <h2 className="font-serif-display mt-2 text-3xl font-bold">Courses &amp; Creator Masterclasses</h2>
        <p className="mt-2 max-w-2xl text-sm text-[#9A9080]">
          Join the early-access waitlist for founder pricing on our guided Tolkien Lore courses and our Local AI Cinema Production Masterclass.
        </p>

        <div className="mt-5 max-w-md">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email to join any course waitlist..."
            className="w-full rounded-xl border border-[#352E22] bg-[#110F0C] px-4 py-2.5 text-sm text-[#F1E9DA] focus:border-[#C8A15A] focus:outline-none"
          />
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {BOOKS_AND_THEMES.courses.map((c) => (
            <div key={c.id} className="flex flex-col justify-between rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">{c.track}</div>
                <h3 className="font-serif-display mt-1.5 text-xl font-bold">{c.title}</h3>
                <div className="mt-2 text-xs text-[#E7CA88]">{c.price} · {c.modules}</div>
                <p className="mt-3 text-xs leading-relaxed text-[#D0C6B4]">{c.desc}</p>
              </div>
              <button
                onClick={() => handleWaitlist(c.id)}
                disabled={!email.includes("@")}
                className="mt-5 w-full rounded-xl border border-[#C8A15A]/60 py-2.5 text-xs font-bold text-[#E7CA88] hover:bg-[#C8A15A] hover:text-[#080706] disabled:opacity-40"
              >
                {joinedCourse === c.id ? "✓ Joined Founder Waitlist!" : "Join Early-Access Waitlist"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
