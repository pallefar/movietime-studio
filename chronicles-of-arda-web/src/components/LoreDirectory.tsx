"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { LORE_ARTICLES } from "@/lib/content";
import { Search } from "lucide-react";

export function LoreDirectory() {
  const categories = useMemo(
    () => ["All", ...Array.from(new Set(LORE_ARTICLES.map((a) => a.category)))],
    []
  );
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return LORE_ARTICLES.filter((a) => {
      if (cat !== "All" && a.category !== cat) return false;
      if (term && !`${a.title} ${a.description} ${a.category}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [cat, q]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2C261D] bg-[#110F0C] p-4">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                cat === c
                  ? "bg-[#C8A15A] text-[#080706]"
                  : "border border-[#352E22] bg-[#16130F] text-[#D0C6B4] hover:border-[#C8A15A]"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8070]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter lore guides..."
            className="w-full rounded-xl border border-[#352E22] bg-[#080706] py-2 pl-9 pr-3 text-xs text-[#F1E9DA] placeholder:text-[#767268] focus:border-[#C8A15A] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((a) => (
          <Link
            key={a.slug}
            href={`/lore/${a.slug}`}
            className="group overflow-hidden rounded-2xl border border-[#2C261D] bg-[#110F0C] transition hover:border-[#C8A15A]"
          >
            <div className="aspect-[16/9] overflow-hidden bg-[#060605]">
              <img
                src={a.image}
                alt={a.title}
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
            </div>
            <div className="p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C8A15A]">
                {a.category} · {a.readTime}
              </div>
              <h2 className="font-serif-display mt-1.5 text-lg font-bold leading-snug text-[#F1E9DA] group-hover:text-[#E7CA88]">
                {a.title}
              </h2>
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#9A9080]">{a.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
