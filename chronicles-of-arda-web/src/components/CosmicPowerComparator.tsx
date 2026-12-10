"use client";

import { useState } from "react";
import { Flame } from "lucide-react";

interface PowerEntity {
  name: string;
  order: string;
  group: "Cosmic / Divine" | "Dark Powers" | "Elves & Heroes";
  score: number; // 0..100 visual mythic scale
  color: string;
  note: string;
}

const ENTITIES: PowerEntity[] = [
  { name: "Eru Ilúvatar", order: "The One · Creator of Eä", group: "Cosmic / Divine", score: 100, color: "#FFF2C9", note: "Absolute omnipotent Creator — spoke reality into being and reshaped the round world." },
  { name: "Melkor (Peak · Before Dispersion)", order: "Mightiest of the Valar", group: "Dark Powers", score: 92, color: "#EF4444", note: "Originally gifted with a share of all other Valar's powers before pouring his essence into Arda." },
  { name: "Manwë & Varda", order: "Elder King & Star-Kindler", group: "Cosmic / Divine", score: 86, color: "#60A5FA", note: "Jointly the mightiest faithful Valar; Melkor feared Varda's light above all other powers." },
  { name: "Ungoliant (Post-Two Trees)", order: "Primordial Spirit of Void", group: "Dark Powers", score: 84, color: "#A855F7", note: "Swollen with the sap of Telperion and Laurelin, she overpowered Morgoth until his Balrogs intervened." },
  { name: "Sauron (With the One Ring)", order: "Greatest of the Maiar", group: "Dark Powers", score: 75, color: "#F97316", note: "Tolkien noted Ring-bearing Sauron in the Second Age was greater in focused might than diminished late-First-Age Morgoth." },
  { name: "Ancalagon the Black", order: "Greatest Winged Dragon", group: "Dark Powers", score: 72, color: "#DC2626", note: "Shattered the three volcanic peaks of Thangorodrim when slain by Eärendil and the Eagles." },
  { name: "Gandalf the White (Olórin Enhanced)", order: "Emissary Sent Back by Eru", group: "Cosmic / Divine", score: 68, color: "#E2E8F0", note: "Returned directly by Eru Ilúvatar with enhanced authority to break Saruman's staff and rally the West." },
  { name: "Durin's Bane / Gothmog", order: "Balrogs (Fallen Fire Maiar)", group: "Dark Powers", score: 65, color: "#FB923C", note: "Corrupted angelic spirits of shadow and flame; Gothmog slew Fëanor, Fingon, and Ecthelion." },
  { name: "Fëanor & Fingolfin", order: "Peak High Princes of the Noldor", group: "Elves & Heroes", score: 58, color: "#E8C97A", note: "Fëanor forged the Silmarils; Fingolfin wounded a fallen Vala seven times in single combat." },
  { name: "Galadriel (With Nenya)", order: "Lady of Lothlórien", group: "Elves & Heroes", score: 55, color: "#FDE68A", note: "Tolkien called her the greatest of the Noldor save Fëanor, maybe wiser than he." },
  { name: "Lúthien Tinúviel", order: "Half-Maia Daughter of Melian", group: "Elves & Heroes", score: 54, color: "#34D399", note: "Wielded Maia enchantment potent enough to put Morgoth and all Angband to sleep." },
];

export function CosmicPowerComparator() {
  const [group, setGroup] = useState<"All" | PowerEntity["group"]>("All");
  const visible = group === "All" ? ENTITIES : ENTITIES.filter((e) => e.group === group);

  return (
    <section className="rounded-2xl border border-[#252836] bg-[#12141B] p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252836] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <Flame className="h-3.5 w-3.5" />
            Mythic Scale Visualizer · Canon Hierarchy
          </div>
          <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F4EFE6]">
            Who Is Truly Most Powerful in Tolkien&apos;s Universe?
          </h3>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["All", "Cosmic / Divine", "Dark Powers", "Elves & Heroes"] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroup(g)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                group === g
                  ? "bg-[#C8A253] text-[#0B0C10]"
                  : "border border-[#2C3042] bg-[#161923] text-[#CFCAC0] hover:border-[#C8A253]"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 space-y-4">
        {visible.map((entity) => (
          <div key={entity.name} className="rounded-xl border border-[#1E2230] bg-[#0D0F16] p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <span className="font-serif-display text-base font-bold text-[#F4EFE6]">{entity.name}</span>
                <span className="ml-2 text-xs text-[#9E9A90]">{entity.order}</span>
              </div>
              <span className="text-xs font-bold" style={{ color: entity.color }}>
                Tier {entity.score}/100
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#1C202E]">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${entity.score}%`,
                  background: `linear-gradient(90deg, ${entity.color}88, ${entity.color})`,
                }}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#BEB9AF]">{entity.note}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
