"use client";

import { useState } from "react";
import { Sparkles, Flame, Waves, Star } from "lucide-react";

const SILMARILS = [
  {
    id: "sky",
    label: "Silmaril I · The Sky",
    destiny: "The Morning Star (Air & Heavens)",
    accent: "#93C5FD",
    icon: Star,
    steps: [
      { holder: "Fëanor of Tirion", era: "YT 1450", detail: "Forged in Valinor capturing the living radiance of Telperion & Laurelin." },
      { holder: "Morgoth's Iron Crown", era: "YT 1495", detail: "Stolen after the murder of Finwë and set inside Morgoth's iron crown in Angband." },
      { holder: "Beren & Lúthien", era: "FA 466", detail: "Pried directly from Morgoth's brow while Lúthien sang Angband to sleep." },
      { holder: "Thingol → Dior → Elwing", era: "FA 466–538", detail: "Set into the Nauglamír necklace; carried by Elwing as she leaped into the sea as a white bird." },
      { holder: "Eärendil the Mariner", era: "FA 542 → Eternal", detail: "Sails forever across the heavens aboard Vingilot — the very Star of Eärendil whose light Galadriel bottled for Frodo!" },
    ],
  },
  {
    id: "earth",
    label: "Silmaril II · The Earth",
    destiny: "The Fiery Chasm (Deep Earth)",
    accent: "#F59E0B",
    icon: Flame,
    steps: [
      { holder: "Fëanor of Tirion", era: "YT 1450", detail: "Born of silima crystal and hallowed by Varda so no evil hand could bear its touch." },
      { holder: "Morgoth's Iron Crown", era: "YT 1495–FA 587", detail: "Remained burned into Morgoth's brow across five centuries of Beleriand's wars." },
      { holder: "Eönwë (Herald of Manwë)", era: "FA 587", detail: "Reclaimed from Morgoth's broken crown at the close of the War of Wrath." },
      { holder: "Maedhros (Eldest Son of Fëanor)", era: "FA 587", detail: "Driven by his terrible Oath, Maedhros stole it from the Valar's camp — and the sacred jewel burned his hand in agony." },
      { holder: "A Fiery Chasm of Arda", era: "FA 587 → End of World", detail: "In despair, Maedhros cast himself and the Silmaril into a gaping fissure of fire deep beneath the Earth." },
    ],
  },
  {
    id: "sea",
    label: "Silmaril III · The Sea",
    destiny: "The Great Sea (Ocean Depths)",
    accent: "#34D399",
    icon: Waves,
    steps: [
      { holder: "Fëanor of Tirion", era: "YT 1450", detail: "The third unrepeatable vessel of the Two Trees' mingled light." },
      { holder: "Morgoth's Iron Crown", era: "YT 1495–FA 587", detail: "Guarded beneath the volcanic smoke of Thangorodrim until the Host of Valinor marched." },
      { holder: "Eönwë (Herald of Manwë)", era: "FA 587", detail: "Held in custody after Morgoth was chained with Angainor." },
      { holder: "Maglor (Singer of the Noldor)", era: "FA 587", detail: "Seized beside Maedhros — yet the jewel scorched Maglor's flesh, proving the Oath had voided their right to hold it." },
      { holder: "Depths of the Belegaer Sea", era: "FA 587 → End of World", detail: "Maglor hurled the Silmaril into the waves and wandered forever along the shores singing sorrowful laments." },
    ],
  },
];

export function SilmarilTracker() {
  const [selectedId, setSelectedId] = useState("sky");
  const current = SILMARILS.find((s) => s.id === selectedId) || SILMARILS[0];

  return (
    <section className="overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B] p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252836] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <Sparkles className="h-3.5 w-3.5" />
            Interactive Relic Journey · Sky, Fire &amp; Sea
          </div>
          <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F4EFE6]">
            Follow the Exact Fate of All Three Silmarils
          </h3>
        </div>

        <div className="flex flex-wrap gap-2">
          {SILMARILS.map((s) => {
            const Icon = s.icon;
            const active = s.id === selectedId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "border-[#E8C97A] bg-[#C8A253] text-[#0B0C10]"
                    : "border-[#2C3042] bg-[#161923] text-[#D6D1C6] hover:border-[#C8A253]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      <div key={current.id} className="mt-6 animate-fade-up">
        <div className="mb-4 flex items-center gap-2 text-xs">
          <span className="rounded-full px-3 py-1 font-bold text-[#0B0C10]" style={{ backgroundColor: current.accent }}>
            Final Resting Place: {current.destiny}
          </span>
        </div>

        <ol className="grid gap-3 md:grid-cols-5">
          {current.steps.map((st, idx) => (
            <li
              key={st.holder}
              className="relative flex flex-col justify-between rounded-xl border border-[#252836] bg-[#0D0F16] p-4"
            >
              <div>
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                  <span style={{ color: current.accent }}>Stage 0{idx + 1}</span>
                  <span className="text-[#8F8B82]">{st.era}</span>
                </div>
                <div className="font-serif-display mt-2 text-sm font-bold text-[#F4EFE6]">{st.holder}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#A6A298]">{st.detail}</p>
              </div>
              <div
                className="mt-3 h-1 w-full rounded-full opacity-75"
                style={{ backgroundColor: current.accent }}
              />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
