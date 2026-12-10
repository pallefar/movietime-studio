"use client";

import { useMemo, useState } from "react";
import { NAME_ELEMENTS } from "@/lib/languages-data";
import { ViralShareBar } from "@/components/ViralShareBar";
import { Sparkles, Volume2 } from "lucide-react";

const ENDINGS = [
  { id: "neutral", label: "Scholar / Neutral (-dil / -dir)", qSuffix: "dil", sSuffix: "dir", title: "Friend & Keeper of" },
  { id: "masculine", label: "Noble Son (-ion / -on)", qSuffix: "ion", sSuffix: "on", title: "Son of" },
  { id: "feminine", label: "Noble Maiden (-iel / -wen)", qSuffix: "iel", sSuffix: "wen", title: "Daughter of" },
];

export function ElvishNameForger() {
  const [userName, setUserName] = useState("");
  const [firstId, setFirstId] = useState("star");
  const [secondId, setSecondId] = useState("fire");
  const [endingId, setEndingId] = useState("neutral");

  const first = NAME_ELEMENTS.find((e) => e.id === firstId) || NAME_ELEMENTS[0];
  const second = NAME_ELEMENTS.find((e) => e.id === secondId) || NAME_ELEMENTS[1];
  const ending = ENDINGS.find((e) => e.id === endingId) || ENDINGS[0];

  const forged = useMemo(() => {
    const same = first.id === second.id;
    const quenyaName = same
      ? `${first.quenya}${ending.qSuffix}`
      : `${first.quenya}${second.quenya.toLowerCase().slice(0, 3)}${ending.qSuffix}`;
    const sindarinName = same
      ? `${first.sindarin}${ending.sSuffix}`
      : `${first.sindarin}${second.sindarin.toLowerCase()}${ending.sSuffix}`;
    const khuzdulEpithet = same
      ? `${first.khuzdul}ûl`
      : `${first.khuzdul}-${second.khuzdul.toLowerCase()}ûl`;
    const meaning = same
      ? `${ending.title} Pure ${first.label}`
      : `${ending.title} ${first.label} & ${second.label}`;
    return { quenyaName, sindarinName, khuzdulEpithet, meaning };
  }, [first, second, ending]);

  const speak = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.82;
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="rounded-2xl border border-[#252836] bg-[#12141B] p-6 shadow-2xl">
      <div className="border-b border-[#252836] pb-4">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
          <Sparkles className="h-3.5 w-3.5" />
          Authentic Root-Based Tolkien Name Generator
        </div>
        <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F4EFE6]">
          Forge Your Quenya, Sindarin &amp; Khuzdul True Name
        </h3>
        <p className="mt-1 text-xs text-[#A6A298]">
          Combine authentic Elvish &amp; Dwarvish philological roots to craft your personal Legendarium identity.
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Controls */}
        <div className="space-y-4 lg:col-span-6">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#CFCAC0]">Your Mortal Name (Optional)</label>
            <input
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="e.g., Alex, Sarah, Thomas..."
              className="w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] px-3.5 py-2.5 text-sm text-[#F4EFE6] placeholder:text-[#767268] focus:border-[#C8A253] focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold text-[#CFCAC0]">1. Choose Primary Mythic Element</div>
            <div className="flex flex-wrap gap-1.5">
              {NAME_ELEMENTS.map((el) => (
                <button
                  key={el.id}
                  type="button"
                  onClick={() => setFirstId(el.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    firstId === el.id
                      ? "bg-[#C8A253] text-[#0B0C10]"
                      : "border border-[#2C3042] bg-[#161923] text-[#D6D1C6] hover:border-[#C8A253]"
                  }`}
                >
                  {el.label} ({el.quenya})
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold text-[#CFCAC0]">2. Choose Secondary Element</div>
            <div className="flex flex-wrap gap-1.5">
              {NAME_ELEMENTS.map((el) => (
                <button
                  key={el.id}
                  type="button"
                  onClick={() => setSecondId(el.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    secondId === el.id
                      ? "bg-sky-400 text-[#0B0C10]"
                      : "border border-[#2C3042] bg-[#161923] text-[#D6D1C6] hover:border-sky-400"
                  }`}
                >
                  {el.label} ({el.sindarin})
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold text-[#CFCAC0]">3. Choose Elvish Suffix Style</div>
            <div className="grid gap-2 sm:grid-cols-3">
              {ENDINGS.map((end) => (
                <button
                  key={end.id}
                  type="button"
                  onClick={() => setEndingId(end.id)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                    endingId === end.id
                      ? "border-[#E8C97A] bg-[#C8A253]/20 text-[#FFF6DB] font-bold"
                      : "border-[#252836] bg-[#161923] text-[#BEB9AF]"
                  }`}
                >
                  {end.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Forged Illuminated Crest Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#C8A253]/50 bg-gradient-to-br from-[#1A1E2D] via-[#12141B] to-[#0B0C10] p-6 lg:col-span-6">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
              ✦ {userName.trim() ? `${userName.trim()} of Arda` : "Your Forged Legendarium Identity"}
            </div>
            <div className="mt-1 text-xs text-[#A6A298]">{forged.meaning}</div>

            <div className="mt-5 space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-[#C8A253]/35 bg-[#0B0C10]/85 px-4 py-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#E8C97A]">
                    Quenya (High-Elven)
                  </div>
                  <div className="font-serif-display text-2xl font-bold text-[#F4EFE6]">{forged.quenyaName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => speak(forged.quenyaName)}
                  aria-label="Hear Quenya name"
                  className="rounded-lg bg-[#C8A253]/20 p-2 text-[#E8C97A] hover:bg-[#C8A253] hover:text-[#0B0C10]"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-sky-400/35 bg-[#0B0C10]/85 px-4 py-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Sindarin (Grey-Elven)
                  </div>
                  <div className="font-serif-display text-2xl font-bold text-[#F4EFE6]">{forged.sindarinName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => speak(forged.sindarinName)}
                  aria-label="Hear Sindarin name"
                  className="rounded-lg bg-sky-400/20 p-2 text-sky-300 hover:bg-sky-400 hover:text-[#0B0C10]"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-amber-500/35 bg-[#0B0C10]/85 px-4 py-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Khuzdul (Dwarven Epithet)
                  </div>
                  <div className="font-serif-display text-xl font-bold text-[#F4EFE6]">{forged.khuzdulEpithet}</div>
                </div>
                <button
                  type="button"
                  onClick={() => speak(forged.khuzdulEpithet)}
                  aria-label="Hear Khuzdul epithet"
                  className="rounded-lg bg-amber-500/20 p-2 text-amber-300 hover:bg-amber-500 hover:text-[#0B0C10]"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <ViralShareBar
              title={`My Elvish Name is ${forged.quenyaName} (${forged.meaning})!`}
              text={`I forged my Tolkien identity at Chronicles of Arda:\n✦ Quenya: ${forged.quenyaName}\n✦ Sindarin: ${forged.sindarinName}\n✦ Dwarvish: ${forged.khuzdulEpithet}\n(${forged.meaning})`}
              path="/languages"
              compact
            />
          </div>
        </div>
      </div>
    </div>
  );
}
