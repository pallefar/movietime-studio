"use client";

import { useState } from "react";
import { ATLAS_REALMS, type AtlasRealm } from "@/lib/universe-data";
import { Compass, Play, Sparkles } from "lucide-react";

const AGE_FILTERS = [
  { id: "all", label: "All Ages" },
  { id: "Years of the Trees", label: "Years of the Trees" },
  { id: "First Age", label: "First Age (Beleriand)" },
  { id: "Second & Third", label: "Second & Third Ages" },
];

const SHORT_NAMES: Record<string, string> = {
  valinor: "Valinor",
  tirion: "Tirion",
  alqualonde: "Alqualondë",
  helcaraxe: "Helcaraxë",
  angband: "Angband",
  gondolin: "Gondolin",
  doriath: "Doriath",
  nargothrond: "Nargothrond",
  numenor: "Númenor",
  cuivienen: "Cuiviénen",
  lothlorien: "Lothlórien",
  mordor: "Mordor",
};

const LABEL_OFFSETS: Record<string, { dx: number; dy: number }> = {
  valinor: { dx: 0, dy: -15 },
  tirion: { dx: 0, dy: 21 },
  alqualonde: { dx: 12, dy: -14 },
  helcaraxe: { dx: 0, dy: -15 },
  angband: { dx: 0, dy: 22 },
  gondolin: { dx: 0, dy: 21 },
  doriath: { dx: 0, dy: 21 },
  nargothrond: { dx: 0, dy: 21 },
  numenor: { dx: 0, dy: 44 },
  cuivienen: { dx: -8, dy: -15 },
  lothlorien: { dx: 0, dy: -15 },
  mordor: { dx: 0, dy: 22 },
};

const JOURNEY_ARCS = [
  {
    id: "great-journey",
    label: "Great Journey of the Elves (Cuiviénen → Valinor)",
    path: "M 895 268 Q 560 155 175 280",
    color: "#60A5FA",
    filter: "Years of the Trees",
  },
  {
    id: "helcaraxe",
    label: "Crossing of the Grinding Ice (Alqualondë → Helcaraxë → Beleriand)",
    path: "M 225 235 Q 250 110 315 82 Q 410 75 520 115",
    color: "#38BDF8",
    filter: "First Age",
  },
  {
    id: "flight-noldor",
    label: "Fëanor's Ships to Losgar & Angband",
    path: "M 225 235 Q 345 190 462 342",
    color: "#F59E0B",
    filter: "First Age",
  },
  {
    id: "numenor-exile",
    label: "Elendil's Fleet (Númenor → Middle-earth)",
    path: "M 318 405 Q 545 445 735 278",
    color: "#C8A253",
    filter: "Second & Third",
  },
];

export function InteractiveArdaMap() {
  const [ageFilter, setAgeFilter] = useState("all");
  const [selected, setSelected] = useState<AtlasRealm>(ATLAS_REALMS[0]);

  const matchesFilter = (realm: AtlasRealm) => {
    if (ageFilter === "all") return true;
    if (ageFilter === "Years of the Trees") return realm.era.includes("Trees");
    if (ageFilter === "First Age") return realm.era.includes("First Age");
    return realm.era.includes("Second") || realm.era.includes("Third");
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B] shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252836] px-5 py-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <Compass className="h-3.5 w-3.5" />
            Animated Interactive Atlas of Arda
          </div>
          <h3 className="font-serif-display mt-0.5 text-xl font-bold text-[#F4EFE6]">
            From Valinor &amp; Beleriand to Númenor &amp; Mount Doom
          </h3>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {AGE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setAgeFilter(f.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                ageFilter === f.id
                  ? "bg-[#C8A253] text-[#0B0C10]"
                  : "border border-[#2C3042] bg-[#161923] text-[#CFCAC0] hover:border-[#C8A253]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-12">
        {/* SVG MAP */}
        <div className="relative bg-[#090B12] p-3 lg:col-span-8">
          <svg
            viewBox="0 0 1000 540"
            className="h-auto w-full rounded-xl border border-[#1E2230]"
            role="img"
            aria-label="Interactive Map of Arda across all Ages"
          >
            <defs>
              <radialGradient id="seaGrad" cx="45%" cy="50%" r="65%">
                <stop offset="0%" stopColor="#131B2E" />
                <stop offset="100%" stopColor="#080A11" />
              </radialGradient>
              <filter id="softGlow">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <rect x="0" y="0" width="1000" height="540" fill="url(#seaGrad)" />

            <g stroke="#242C42" strokeWidth="0.6" strokeDasharray="3 5" opacity="0.55">
              <line x1="0" y1="135" x2="1000" y2="135" />
              <line x1="0" y1="270" x2="1000" y2="270" />
              <line x1="0" y1="405" x2="1000" y2="405" />
              <line x1="260" y1="0" x2="260" y2="540" />
              <line x1="520" y1="0" x2="520" y2="540" />
              <line x1="780" y1="0" x2="780" y2="540" />
            </g>

            {/* Aman */}
            <path
              d="M 40 70 Q 170 60 225 140 Q 250 230 220 330 Q 175 430 70 465 L 25 465 L 25 80 Z"
              fill="#191C28"
              stroke="#C8A253"
              strokeOpacity="0.38"
              strokeWidth="1.5"
            />
            <text x="52" y="122" fill="#E8C97A" fontSize="12" fontFamily="Georgia, serif" letterSpacing="2.5" opacity="0.72">
              AMAN · UNDYING LANDS
            </text>

            {/* Helcaraxë Ice Bridge */}
            <path
              d="M 215 95 Q 315 58 425 90 Q 355 110 240 120 Z"
              fill="#1A2C3E"
              stroke="#38BDF8"
              strokeOpacity="0.45"
              strokeWidth="1.2"
            />

            {/* Beleriand */}
            <path
              d="M 415 95 Q 560 72 655 130 L 650 385 Q 550 420 445 395 Q 395 310 410 200 Z"
              fill="#161B27"
              stroke="#60A5FA"
              strokeOpacity="0.35"
              strokeDasharray="6 4"
              strokeWidth="1.4"
            />
            <text x="455" y="176" fill="#93C5FD" fontSize="11" fontFamily="Georgia, serif" letterSpacing="2.5" opacity="0.65">
              BELERIAND (1ST AGE)
            </text>

            {/* Númenor Star Island */}
            <polygon
              points="318,376 329,396 350,398 334,412 339,433 318,421 297,433 302,412 286,398 307,396"
              fill="#231F18"
              stroke="#C8A253"
              strokeOpacity="0.75"
              strokeWidth="1.5"
            />

            {/* Middle-earth */}
            <path
              d="M 655 120 Q 820 85 965 135 L 965 465 Q 820 480 680 440 Q 645 380 650 250 Z"
              fill="#171A24"
              stroke="#C8A253"
              strokeOpacity="0.32"
              strokeWidth="1.5"
            />
            <text x="735" y="160" fill="#D6D1C6" fontSize="12" fontFamily="Georgia, serif" letterSpacing="2.5" opacity="0.72">
              MIDDLE-EARTH
            </text>

            <text x="265" y="302" fill="#6B7C9E" fontSize="10.5" fontStyle="italic" letterSpacing="2.5" opacity="0.68">
              BELEGAER · GREAT SEA
            </text>

            {/* Animated Migration / Quest Arcs */}
            {JOURNEY_ARCS.map((arc) => {
              const visible = ageFilter === "all" || ageFilter === arc.filter;
              return (
                <path
                  key={arc.id}
                  d={arc.path}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth={visible ? 2.1 : 0.8}
                  strokeOpacity={visible ? 0.65 : 0.12}
                  strokeDasharray="8 8"
                  className={visible ? "animate-dash-flow" : ""}
                />
              );
            })}

            {/* Clickable Realm Beacons with crisp dark stroke halo for zero visual overlap */}
            {ATLAS_REALMS.map((realm) => {
              const active = matchesFilter(realm);
              const isSelected = selected.id === realm.id;
              const offset = LABEL_OFFSETS[realm.id] || { dx: 0, dy: -14 };
              return (
                <g
                  key={realm.id}
                  transform={`translate(${realm.x}, ${realm.y})`}
                  onClick={() => setSelected(realm)}
                  className="cursor-pointer"
                  opacity={active ? 1 : 0.28}
                >
                  {isSelected && (
                    <circle
                      r="16"
                      fill="none"
                      stroke={realm.color}
                      strokeWidth="2"
                      strokeOpacity="0.85"
                      filter="url(#softGlow)"
                    />
                  )}
                  <circle
                    r={isSelected ? 8.2 : 6}
                    fill={realm.color}
                    stroke="#0B0C10"
                    strokeWidth="2"
                    filter="url(#softGlow)"
                  />
                  <text
                    x={offset.dx}
                    y={offset.dy}
                    textAnchor="middle"
                    fill={isSelected ? "#FFF6DB" : "#E2DDD2"}
                    stroke="#090B12"
                    strokeWidth="4.2"
                    style={{ paintOrder: "stroke" }}
                    fontSize={isSelected ? "12" : "10.8"}
                    fontWeight={isSelected ? "700" : "600"}
                  >
                    {SHORT_NAMES[realm.id] || realm.name}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="mt-2.5 flex flex-wrap items-center gap-4 px-2 text-[11px] text-[#9E9A90]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-[#60A5FA]" /> Great Journey of the Elves
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-[#38BDF8]" /> Helcaraxë Ice Crossing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-[#F59E0B]" /> Flight of the Noldor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full bg-[#C8A253]" /> Exiles of Númenor
            </span>
          </div>
        </div>

        {/* INSPECTOR PANEL */}
        <div className="flex flex-col justify-between border-t border-[#252836] bg-[#12141B] p-6 lg:col-span-4 lg:border-l lg:border-t-0">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B0C10]"
                style={{ backgroundColor: selected.color }}
              >
                <Sparkles className="h-3 w-3" />
                {selected.era}
              </span>
              <span className="text-[11px] text-[#8F8B82]">{selected.region}</span>
            </div>

            <h4 className="font-serif-display mt-3 text-2xl font-bold text-[#F4EFE6]">{selected.name}</h4>
            <p className="mt-3 text-sm leading-relaxed text-[#CFCAC0]">{selected.summary}</p>

            <div className="mt-5">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">Key Figures</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selected.keyFigures.map((fig) => (
                  <span
                    key={fig}
                    className="rounded-lg border border-[#2C3042] bg-[#181B26] px-2.5 py-1 text-xs font-medium text-[#E8E2D5]"
                  >
                    {fig}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#8F8B82]">Quick Jump Realms</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ATLAS_REALMS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelected(r)}
                    className={`rounded-md px-2 py-1 text-[11px] transition ${
                      selected.id === r.id
                        ? "bg-[#C8A253] font-bold text-[#0B0C10]"
                        : "bg-[#1A1D28] text-[#B4B0A6] hover:text-[#E8C97A]"
                    }`}
                  >
                    {SHORT_NAMES[r.id] || r.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-[#252836] pt-4">
            {selected.youtubeId ? (
              <a
                href={`https://youtu.be/${selected.youtubeId}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C8A253] px-4 py-2.5 text-xs font-bold text-[#0B0C10] transition hover:bg-[#E8C97A]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Watch Illustrated Episode Covering This Realm →
              </a>
            ) : (
              <div className="rounded-xl border border-[#2C3042] bg-[#161923] px-4 py-2.5 text-center text-xs text-[#A6A298]">
                Featured in upcoming Parts IV–IX of our Illustrated Series
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
