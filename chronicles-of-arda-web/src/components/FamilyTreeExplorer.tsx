"use client";

import { useMemo, useState } from "react";
import { ROYAL_LINEAGE, type LineageNode } from "@/lib/universe-data";
import { GitBranch, Crown } from "lucide-react";

const GEN_LABELS = [
  "Gen I · Founders",
  "Gen II · High Princes",
  "Gen III · Beleriand Lords",
  "Gen IV · Hidden City",
  "Gen V · Star-Bearers",
  "Gen VI · Rivendell & Númenor",
];

export function FamilyTreeExplorer() {
  const [selectedId, setSelectedId] = useState<string>("elrond");

  const nodeMap = useMemo(() => {
    const m = new Map<string, LineageNode>();
    for (const n of ROYAL_LINEAGE) m.set(n.id, n);
    return m;
  }, []);

  const { ancestors, descendants } = useMemo(() => {
    const anc = new Set<string>();
    const desc = new Set<string>();

    const walkUp = (id: string) => {
      const node = nodeMap.get(id);
      if (!node) return;
      for (const p of node.parents) {
        if (!anc.has(p)) {
          anc.add(p);
          walkUp(p);
        }
      }
    };

    const walkDown = (id: string) => {
      for (const n of ROYAL_LINEAGE) {
        if (n.parents.includes(id) && !desc.has(n.id)) {
          desc.add(n.id);
          walkDown(n.id);
        }
      }
    };

    walkUp(selectedId);
    walkDown(selectedId);
    return { ancestors: anc, descendants: desc };
  }, [selectedId, nodeMap]);

  const selected = nodeMap.get(selectedId) || ROYAL_LINEAGE[0];

  const byGen = useMemo(() => {
    const groups: LineageNode[][] = [[], [], [], [], [], []];
    for (const n of ROYAL_LINEAGE) {
      groups[Math.min(n.gen, 5)].push(n);
    }
    return groups;
  }, []);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B] shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252836] px-5 py-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <GitBranch className="h-3.5 w-3.5" />
            Interactive Royal Bloodlines Explorer
          </div>
          <h3 className="font-serif-display mt-0.5 text-xl font-bold text-[#F4EFE6]">
            From Finwë &amp; Thingol to Galadriel, Elrond &amp; Aragorn&apos;s Ancestor Elros
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#E8C97A]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E8C97A]" /> Direct Ancestor
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Direct Descendant
          </span>
        </div>
      </div>

      <div className="grid lg:grid-cols-12">
        {/* Interactive Generation Columns */}
        <div className="space-y-4 p-5 lg:col-span-8">
          {byGen.map((nodes, genIdx) => (
            <div key={genIdx} className="rounded-xl border border-[#1E2230] bg-[#0D0F16] p-3">
              <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-[#7E7B73]">
                {GEN_LABELS[genIdx]}
              </div>
              <div className="flex flex-wrap gap-2">
                {nodes.map((node) => {
                  const isSel = node.id === selectedId;
                  const isAnc = ancestors.has(node.id);
                  const isDesc = descendants.has(node.id);

                  let styles = "border-[#252836] bg-[#141722] text-[#BEB9AF] hover:border-[#C8A253]/60";
                  if (isSel) {
                    styles = "border-[#E8C97A] bg-[#C8A253] text-[#0B0C10] shadow-lg shadow-[#C8A253]/20";
                  } else if (isAnc) {
                    styles = "border-[#E8C97A]/80 bg-[#E8C97A]/15 text-[#FFF2C9]";
                  } else if (isDesc) {
                    styles = "border-emerald-400/80 bg-emerald-500/15 text-emerald-200";
                  }

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedId(node.id)}
                      className={`rounded-xl border px-3 py-2 text-left transition ${styles}`}
                    >
                      <div className="font-serif-display text-xs font-bold">{node.name}</div>
                      <div className={`text-[10px] ${isSel ? "text-[#0B0C10]/80" : "text-[#8F8B82]"}`}>
                        {node.house}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Selected Lineage Dossier */}
        <div className="flex flex-col justify-between border-t border-[#252836] bg-[#101219] p-6 lg:col-span-4 lg:border-l lg:border-t-0">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C8A253]/40 bg-[#C8A253]/10 px-3 py-1 text-[11px] font-bold text-[#E8C97A]">
              <Crown className="h-3.5 w-3.5" />
              {selected.house}
            </div>
            <h4 className="font-serif-display mt-3 text-2xl font-bold text-[#F4EFE6]">{selected.name}</h4>
            <div className="mt-1 text-xs font-semibold text-[#C8A253]">{selected.title}</div>
            <div className="mt-1 text-[11px] text-[#8F8B82]">Era: {selected.era}</div>

            <p className="mt-4 text-sm leading-relaxed text-[#D6D1C6]">{selected.note}</p>

            <div className="mt-5 space-y-3 border-t border-[#252836] pt-4 text-xs">
              <div>
                <div className="font-bold uppercase tracking-wider text-[#E8C97A]">
                  Ancestors ({ancestors.size})
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ancestors.size === 0 ? (
                    <span className="text-[#8F8B82]">Primordial Founder of the First Age</span>
                  ) : (
                    Array.from(ancestors).map((id) => {
                      const n = nodeMap.get(id);
                      if (!n) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSelectedId(id)}
                          className="rounded-md border border-[#E8C97A]/40 bg-[#E8C97A]/10 px-2 py-0.5 text-[11px] text-[#FFF2C9] hover:bg-[#E8C97A]/20"
                        >
                          {n.name}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div>
                <div className="font-bold uppercase tracking-wider text-emerald-300">
                  Descendants ({descendants.size})
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {descendants.size === 0 ? (
                    <span className="text-[#8F8B82]">
                      {selected.id === "elrond"
                        ? "Father of Arwen Undómiel, Elladan & Elrohir"
                        : selected.id === "elros"
                          ? "Kings of Númenor → Elendil → Isildur → Aragorn II Elessar!"
                          : "Direct branch ends or continues into later Ages"}
                    </span>
                  ) : (
                    Array.from(descendants).map((id) => {
                      const n = nodeMap.get(id);
                      if (!n) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSelectedId(id)}
                          className="rounded-md border border-emerald-400/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20"
                        >
                          {n.name}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-[#252836] bg-[#161923] p-3.5 text-xs text-[#BEB9AF]">
            <span className="font-bold text-[#E8C97A]">Mind-Blowing Lore Fact:</span> Aragorn and Arwen are both direct descendants of Eärendil &amp; Elwing — making Elrond Aragorn&apos;s great-great-uncle (60+ generations removed via Elros)!
          </div>
        </div>
      </div>
    </div>
  );
}
