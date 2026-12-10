"use client";

import { useState } from "react";
import { ATLAS_REALMS, type AtlasRealm } from "@/lib/universe-data";
import { CornerFlourishes } from "@/components/TolkienOrnaments";
import { Play } from "lucide-react";

const AGE_FILTERS = [
  { id: "all", label: "All Ages" },
  { id: "Years of the Trees", label: "Years of the Trees" },
  { id: "First Age", label: "First Age" },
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
  valinor: { dx: 0, dy: -16 },
  tirion: { dx: -8, dy: 22 },
  alqualonde: { dx: 18, dy: 20 },
  helcaraxe: { dx: 0, dy: -16 },
  angband: { dx: 0, dy: 23 },
  gondolin: { dx: 0, dy: 22 },
  doriath: { dx: 0, dy: 22 },
  nargothrond: { dx: -10, dy: -15 },
  numenor: { dx: 0, dy: 44 },
  cuivienen: { dx: -10, dy: -16 },
  lothlorien: { dx: 10, dy: 22 },
  mordor: { dx: 0, dy: 23 },
};

const JOURNEY_ARCS = [
  {
    id: "great-journey",
    label: "Great Journey of the Elves",
    path: "M 895 268 Q 560 155 175 280",
    color: "#E7CA88",
    filter: "Years of the Trees",
  },
  {
    id: "helcaraxe",
    label: "Crossing of the Grinding Ice",
    path: "M 225 235 Q 250 110 315 82 Q 410 75 520 115",
    color: "#B9D5E8",
    filter: "First Age",
  },
  {
    id: "flight-noldor",
    label: "Flight of the Noldor",
    path: "M 225 235 Q 345 190 462 342",
    color: "#D98643",
    filter: "First Age",
  },
  {
    id: "numenor-exile",
    label: "Voyage of the Faithful",
    path: "M 318 405 Q 545 445 735 278",
    color: "#C8A15A",
    filter: "Second & Third",
  },
];

// Hand-drawn SVG mountain peak path helper
function MountainRange({ peaks }: { peaks: Array<[number, number, number]> }) {
  return (
    <g stroke="#8A7045" strokeOpacity="0.62" fill="#1F1912" strokeWidth="1.1" strokeLinejoin="round">
      {peaks.map(([x, y, s], i) => (
        <g key={i}>
          <path d={`M ${x - s} ${y} L ${x} ${y - s * 1.15} L ${x + s} ${y}`} />
          <path d={`M ${x} ${y - s * 1.15} L ${x + s * 0.25} ${y - s * 0.15}`} strokeOpacity="0.35" />
        </g>
      ))}
    </g>
  );
}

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
    <div className="folio-frame relative overflow-hidden rounded-sm">
      <CornerFlourishes />

      {/* Cartographer's Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2C261D] px-6 py-5">
        <div>
          <div className="font-serif-display text-[10px] font-semibold uppercase tracking-[0.28em] text-[#C8A15A]">
            Cartographia Ardae · Interactive Parchment Atlas
          </div>
          <h3 className="font-serif-display mt-1 text-2xl font-semibold tracking-wide text-[#F1E9DA]">
            The Lands of Aman, Beleriand, Númenor &amp; Middle-earth
          </h3>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {AGE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setAgeFilter(f.id)}
              className={`rounded-sm border px-3 py-1.5 font-serif-display text-[10px] uppercase tracking-[0.14em] transition ${
                ageFilter === f.id
                  ? "border-[#E7CA88] bg-[#C8A15A] font-bold text-[#080706]"
                  : "border-[#2C261D] bg-[#110F0C] text-[#B6AC9A] hover:border-[#C8A15A]/60 hover:text-[#F1E9DA]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-12">
        {/* HAND-DRAWN CARTOGRAPHER'S SVG MAP */}
        <div className="relative bg-[#0C0A08] p-4 lg:col-span-8">
          <svg
            viewBox="0 0 1000 540"
            className="h-auto w-full border border-[#3A3021]"
            role="img"
            aria-label="Hand-drawn Interactive Cartographer's Map of Arda"
          >
            <defs>
              <radialGradient id="vellumSea" cx="48%" cy="48%" r="68%">
                <stop offset="0%" stopColor="#171410" />
                <stop offset="65%" stopColor="#0E0C09" />
                <stop offset="100%" stopColor="#080705" />
              </radialGradient>
              <radialGradient id="landFill" cx="50%" cy="40%" r="70%">
                <stop offset="0%" stopColor="#262017" />
                <stop offset="100%" stopColor="#18140E" />
              </radialGradient>
              <filter id="inkGlow">
                <feGaussianBlur stdDeviation="2.8" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Aged dark parchment sea */}
            <rect x="0" y="0" width="1000" height="540" fill="url(#vellumSea)" />

            {/* Double-ruled antique cartography border */}
            <rect x="8" y="8" width="984" height="524" fill="none" stroke="#8C7040" strokeOpacity="0.45" strokeWidth="1" />
            <rect x="13" y="13" width="974" height="514" fill="none" stroke="#8C7040" strokeOpacity="0.22" strokeWidth="0.7" />

            {/* Subtle rhumb / navigation lines radiating from compass rose */}
            <g stroke="#8C7040" strokeWidth="0.5" strokeOpacity="0.16">
              <line x1="115" y1="455" x2="980" y2="120" />
              <line x1="115" y1="455" x2="980" y2="310" />
              <line x1="115" y1="455" x2="720" y2="20" />
              <line x1="115" y1="455" x2="410" y2="20" />
              <line x1="115" y1="455" x2="980" y2="480" />
            </g>

            {/* Sea wave flourishes */}
            <g stroke="#7A6542" strokeOpacity="0.22" fill="none" strokeWidth="0.9">
              <path d="M 275 180 q 12 -5 24 0 t 24 0" />
              <path d="M 330 330 q 12 -5 24 0 t 24 0" />
              <path d="M 240 375 q 10 -4 20 0 t 20 0" />
              <path d="M 410 470 q 14 -5 28 0 t 28 0" />
            </g>

            {/* Aman (Undying Lands) */}
            <path
              d="M 34 62 Q 158 52 222 132 Q 252 228 218 332 Q 178 418 72 448 L 24 448 L 24 75 Z"
              fill="url(#landFill)"
              stroke="#C8A15A"
              strokeOpacity="0.5"
              strokeWidth="1.4"
            />
            {/* Pelóri Mountain Wall of Valinor */}
            <MountainRange
              peaks={[
                [150, 175, 11],
                [162, 200, 13],
                [158, 228, 15],
                [155, 258, 12],
                [148, 315, 11],
                [136, 355, 10],
              ]}
            />
            <text
              x="34"
              y="132"
              fill="#D8B675"
              fontSize="10.5"
              fontFamily="Georgia, serif"
              letterSpacing="2.2"
              opacity="0.82"
            >
              AMAN · VALINOR
            </text>

            {/* Helcaraxë Ice Strait */}
            <path
              d="M 212 94 Q 315 56 425 88 Q 355 112 238 118 Z"
              fill="#182026"
              stroke="#9FB9C9"
              strokeOpacity="0.45"
              strokeDasharray="3 3"
              strokeWidth="1.1"
            />

            {/* Beleriand (Sunken First Age West) */}
            <path
              d="M 418 96 Q 558 72 652 132 L 648 386 Q 546 420 444 392 Q 398 312 412 204 Z"
              fill="url(#landFill)"
              stroke="#B49560"
              strokeOpacity="0.48"
              strokeDasharray="5 4"
              strokeWidth="1.3"
            />
            {/* Thangorodrim Volcanic Peaks & Ered Luin */}
            <MountainRange
              peaks={[
                [495, 118, 12],
                [520, 115, 16],
                [546, 118, 12],
                [642, 180, 10],
                [644, 215, 11],
                [642, 255, 10],
                [640, 295, 10],
              ]}
            />
            {/* River Sirion */}
            <path
              d="M 505 162 Q 522 240 508 315 Q 500 355 486 392"
              fill="none"
              stroke="#688296"
              strokeOpacity="0.5"
              strokeWidth="1.3"
            />
            <text
              x="456"
              y="174"
              fill="#C4AE84"
              fontSize="11"
              fontFamily="Georgia, serif"
              letterSpacing="2.8"
              opacity="0.72"
            >
              BELERIAND
            </text>

            {/* Númenor Five-Pointed Star Island */}
            <polygon
              points="318,376 329,396 350,398 334,412 339,433 318,421 297,433 302,412 286,398 307,396"
              fill="#261E14"
              stroke="#E7CA88"
              strokeOpacity="0.82"
              strokeWidth="1.4"
            />

            {/* Middle-earth (Eriador, Misty Mountains, Rhovanion, Mordor, Cuiviénen) */}
            <path
              d="M 654 120 Q 815 86 966 135 L 966 468 Q 820 482 680 440 Q 644 378 648 250 Z"
              fill="url(#landFill)"
              stroke="#C8A15A"
              strokeOpacity="0.45"
              strokeWidth="1.4"
            />
            {/* Misty Mountains & Ephel Dúath (Mordor Ring) */}
            <MountainRange
              peaks={[
                [715, 185, 11],
                [716, 222, 13],
                [714, 260, 13],
                [712, 300, 12],
                [796, 392, 10],
                [818, 385, 11],
                [845, 390, 10],
                [805, 428, 10],
                [836, 430, 10],
              ]}
            />
            {/* Great River Anduin */}
            <path
              d="M 744 195 Q 765 275 748 355 Q 742 405 724 445"
              fill="none"
              stroke="#688296"
              strokeOpacity="0.52"
              strokeWidth="1.4"
            />
            <text
              x="742"
              y="156"
              fill="#D8CEBC"
              fontSize="12"
              fontFamily="Georgia, serif"
              letterSpacing="3"
              opacity="0.74"
            >
              MIDDLE-EARTH
            </text>

            <text
              x="258"
              y="322"
              fill="#A89574"
              stroke="#0A0907"
              strokeWidth="3"
              style={{ paintOrder: "stroke" }}
              fontSize="10.5"
              fontFamily="Georgia, serif"
              fontStyle="italic"
              letterSpacing="3"
              opacity="0.86"
            >
              BELEGAER · THE GREAT SEA
            </text>

            {/* Authentic Cartographer's Compass Rose (Bottom Left) */}
            <g transform="translate(115, 455)" opacity="0.78">
              <circle r="34" fill="none" stroke="#C8A15A" strokeOpacity="0.4" strokeWidth="0.9" />
              <circle r="28" fill="none" stroke="#C8A15A" strokeOpacity="0.25" strokeWidth="0.7" />
              <path d="M 0 -30 L 5 -6 L 30 0 L 5 6 L 0 30 L -5 6 L -30 0 L -5 -6 Z" fill="#C8A15A" fillOpacity="0.65" />
              <path d="M -18 -18 L -3 -3 L 18 -18 L 3 3 L 18 18 L 3 -3 L -18 18 L -3 3 Z" fill="#8C7040" fillOpacity="0.45" />
              <text y="-38" textAnchor="middle" fill="#E7CA88" fontSize="9" fontFamily="Georgia, serif">N</text>
            </g>

            {/* Animated Ink Migration & Voyage Paths */}
            {JOURNEY_ARCS.map((arc) => {
              const visible = ageFilter === "all" || ageFilter === arc.filter;
              return (
                <path
                  key={arc.id}
                  d={arc.path}
                  fill="none"
                  stroke={arc.color}
                  strokeWidth={visible ? 1.9 : 0.7}
                  strokeOpacity={visible ? 0.68 : 0.12}
                  strokeDasharray="7 7"
                  className={visible ? "animate-dash-flow" : ""}
                />
              );
            })}

            {/* Clickable Realm Ink Beacons */}
            {ATLAS_REALMS.map((realm) => {
              const active = matchesFilter(realm);
              const isSelected = selected.id === realm.id;
              const offset = LABEL_OFFSETS[realm.id] || { dx: 0, dy: -15 };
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
                      stroke="#E7CA88"
                      strokeWidth="1.6"
                      strokeOpacity="0.88"
                      filter="url(#inkGlow)"
                    />
                  )}
                  <circle
                    r={isSelected ? 7.5 : 5.4}
                    fill={isSelected ? "#E7CA88" : realm.color}
                    stroke="#0A0907"
                    strokeWidth="2"
                    filter="url(#inkGlow)"
                  />
                  <text
                    x={offset.dx}
                    y={offset.dy}
                    textAnchor="middle"
                    fill={isSelected ? "#FFF4D4" : "#E5DCCB"}
                    stroke="#0A0907"
                    strokeWidth="4.4"
                    style={{ paintOrder: "stroke" }}
                    fontFamily="Georgia, serif"
                    fontSize={isSelected ? "12.5" : "11"}
                    fontWeight={isSelected ? "700" : "600"}
                  >
                    {SHORT_NAMES[realm.id] || realm.name}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="mt-3 flex flex-wrap items-center gap-5 px-2 font-book text-xs italic text-[#9A9080]">
            <span className="inline-flex items-center gap-2">
              <span className="h-[2px] w-5 bg-[#E7CA88]" /> Great Journey of the Elves
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-[2px] w-5 bg-[#B9D5E8]" /> Crossing of the Helcaraxë
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-[2px] w-5 bg-[#D98643]" /> Flight of the Noldor
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-[2px] w-5 bg-[#C8A15A]" /> Exiles of Númenor
            </span>
          </div>
        </div>

        {/* CARTOGRAPHER'S FOLIO INSPECTOR */}
        <div className="flex flex-col justify-between border-t border-[#2C261D] bg-[#110F0C] p-6 lg:col-span-4 lg:border-l lg:border-t-0">
          <div>
            <div className="flex items-center justify-between gap-2 font-serif-display text-[10px] uppercase tracking-[0.2em]">
              <span className="text-[#E7CA88]">{selected.era}</span>
              <span className="text-[#8A8070]">{selected.region}</span>
            </div>

            <h4 className="font-serif-display mt-3 text-2xl font-semibold text-[#F1E9DA]">{selected.name}</h4>
            <div className="mt-3 h-[1px] w-16 bg-[#C8A15A]/50" />
            <p className="font-book mt-4 text-lg leading-relaxed text-[#D8CEBC]">{selected.summary}</p>

            <div className="mt-6">
              <div className="font-serif-display text-[10px] uppercase tracking-[0.2em] text-[#C8A15A]">
                Notable Figures
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {selected.keyFigures.map((fig) => (
                  <span
                    key={fig}
                    className="border border-[#2C261D] bg-[#181511] px-2.5 py-1 font-book text-sm text-[#E5DCCB]"
                  >
                    {fig}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-6">
              <div className="font-serif-display text-[10px] uppercase tracking-[0.2em] text-[#8A8070]">
                Select Realm on the Chart
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {ATLAS_REALMS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelected(r)}
                    className={`border px-2 py-1 font-book text-xs transition ${
                      selected.id === r.id
                        ? "border-[#E7CA88] bg-[#C8A15A] font-semibold text-[#080706]"
                        : "border-[#252018] bg-[#14110D] text-[#B6AC9A] hover:border-[#C8A15A]/50 hover:text-[#F1E9DA]"
                    }`}
                  >
                    {SHORT_NAMES[r.id] || r.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-[#2C261D] pt-5">
            {selected.youtubeId ? (
              <a
                href={`https://youtu.be/${selected.youtubeId}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 border border-[#C8A15A] bg-[#C8A15A] px-4 py-2.5 font-serif-display text-[11px] font-bold uppercase tracking-[0.14em] text-[#080706] transition hover:bg-[#E7CA88]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Watch Illustrated Chronicle →
              </a>
            ) : (
              <div className="border border-[#2C261D] bg-[#15120E] px-4 py-2.5 text-center font-book text-sm italic text-[#9A9080]">
                Forthcoming in Parts IV–IX of the Illustrated Series
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
