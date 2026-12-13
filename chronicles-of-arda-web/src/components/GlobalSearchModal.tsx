"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { TOLKIEN_BOOKS, TOLKIEN_LETTERS } from "@/lib/canon-data";
import { EPISODES, LORE_ARTICLES } from "@/lib/content";
import { ATLAS_REALMS } from "@/lib/universe-data";
import { Search, X, ArrowRight } from "lucide-react";

interface SearchItem {
  id: string;
  kind: "Lore Guide" | "Tolkien Book" | "Letter" | "Atlas Realm" | "Episode" | "Tool / Game";
  title: string;
  subtitle: string;
  href: string;
  external?: boolean;
}

export function GlobalSearchModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const index = useMemo<SearchItem[]>(() => {
    const items: SearchItem[] = [
      { id: "tool-universe", kind: "Tool / Game", title: "Interactive Atlas of Arda, Ages & Bloodlines", subtitle: "Start-to-finish visual universe studio", href: "/universe" },
      { id: "tool-tv", kind: "Tool / Game", title: "Cast to TV & Living Room Theater Popup", subtitle: "In-page cinema player, Chromecast, AirPlay & First Age Art Gallery", href: "#open-cast-modal" },
      { id: "tool-languages", kind: "Tool / Game", title: "Learn All 8 Tolkien Languages (Quenya, Sindarin, Khuzdul, Black Speech)", subtitle: "Duolingo-style academy, Elvish Name Forger & Cirth Rune Studio", href: "/languages" },
      { id: "tool-games", kind: "Tool / Game", title: "Arda-dle, Which Great House? & Loremaster Trial", subtitle: "5 interactive Middle-earth mini-games", href: "/games" },
      { id: "tool-giveaway", kind: "Tool / Game", title: "1,000-Subscriber Starlight Merch & Art Book Giveaway", subtitle: "Win official hoodies & jewelry + instant FREE 17-page Art Book", href: "/giveaway" },
      { id: "tool-guide", kind: "Tool / Game", title: "Free 17-Page Collector's First Age Art Book", subtitle: "Instant PDF + 10 HD desktop wallpapers", href: "/free-guide" },
      ...LORE_ARTICLES.map((a) => ({
        id: `lore-${a.slug}`,
        kind: "Lore Guide" as const,
        title: a.title,
        subtitle: `${a.category} · ${a.readTime}`,
        href: `/lore/${a.slug}`,
      })),
      ...TOLKIEN_BOOKS.map((b) => ({
        id: `book-${b.id}`,
        kind: "Tolkien Book" as const,
        title: `${b.title} (${b.year})`,
        subtitle: `${b.category} · ${b.age}`,
        href: "/canon",
      })),
      ...TOLKIEN_LETTERS.map((l) => ({
        id: `letter-${l.number}`,
        kind: "Letter" as const,
        title: `${l.number}: ${l.title}`,
        subtitle: `${l.year} · To ${l.recipient}`,
        href: "/letters",
      })),
      ...ATLAS_REALMS.map((r) => ({
        id: `realm-${r.id}`,
        kind: "Atlas Realm" as const,
        title: r.name,
        subtitle: `${r.region} · ${r.era}`,
        href: "/universe",
      })),
      ...EPISODES.map((ep) => ({
        id: `ep-${ep.id}`,
        kind: "Episode" as const,
        title: `${ep.part}: ${ep.title}`,
        subtitle: `${ep.duration} · Watch Free on YouTube`,
        href: `https://youtu.be/${ep.youtubeId}`,
        external: true,
      })),
    ];
    return items;
  }, []);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return index.slice(0, 8);
    return index
      .filter((item) => `${item.title} ${item.subtitle} ${item.kind}`.toLowerCase().includes(term))
      .slice(0, 12);
  }, [index, q]);

  const navigate = (item: SearchItem) => {
    setOpen(false);
    setQ("");
    if (item.href === "#open-cast-modal") {
      window.dispatchEvent(new CustomEvent("arda:open-cast", { detail: {} }));
      return;
    }
    if (item.external) {
      window.open(item.href, "_blank", "noopener,noreferrer");
    } else {
      router.push(item.href);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search Tolkien Universe"
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#352E22] bg-[#131620] px-2.5 py-1.5 text-xs text-[#B6AC9A] transition hover:border-[#C8A15A] hover:text-[#E7CA88]"
      >
        <Search className="h-3.5 w-3.5" />
        <span className="hidden 2xl:inline">Search Lore</span>
        <kbd className="hidden rounded bg-[#241F18] px-1.5 py-0.5 text-[10px] font-bold text-[#8A8070] xl:inline">
          ⌘K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-20 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#C8A15A]/50 bg-[#110F0C] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[#2C261D] px-4 py-3.5">
              <Search className="h-4 w-4 text-[#C8A15A]" />
              <input
                autoFocus
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search 26 books, Tolkien's Letters, Silmarils, Gandalf, Balrogs, realms..."
                className="w-full bg-transparent text-sm text-[#F1E9DA] placeholder:text-[#7A766D] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-[#8A8070] hover:bg-[#241F18] hover:text-[#F1E9DA]"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] divide-y divide-[#221D16] overflow-y-auto p-2">
              {results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#1A1611]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#C8A15A]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#E7CA88]">
                        {item.kind}
                      </span>
                      <span className="truncate font-serif-display text-sm font-bold text-[#F1E9DA]">
                        {item.title}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-[#9E9A90]">{item.subtitle}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#C8A15A]" />
                </button>
              ))}
              {results.length === 0 && (
                <div className="py-10 text-center text-xs text-[#8A8070]">
                  No entries matched &ldquo;{q}&rdquo;. Try searching &ldquo;Gandalf&rdquo;, &ldquo;Letter #131&rdquo;,
                  &ldquo;Númenor&rdquo;, or &ldquo;Fëanor&rdquo;.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
