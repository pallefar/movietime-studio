"use client";

import { useState } from "react";
import { Volume2, Languages } from "lucide-react";

interface ElvishEntry {
  word: string;
  phonetic: string;
  speechText: string;
  tongue: "Quenya" | "Sindarin" | "Adûnaic / Valarin";
  meaning: string;
  tip: string;
}

const ENTRIES: ElvishEntry[] = [
  { word: "Ainulindalë", phonetic: "EYE-noo-lin-DAH-leh", speechText: "Eye noo lin dah leh", tongue: "Quenya", meaning: "The Music of the Ainur", tip: "Final 'ë' is ALWAYS pronounced as a soft 'eh', never silent." },
  { word: "Eru Ilúvatar", phonetic: "EH-roo ee-LOO-vah-tar", speechText: "Eh roo ee loo vah tar", tongue: "Quenya", meaning: "The One, Father of All", tip: "Stress falls on the accented long 'ú' in Ilúvatar." },
  { word: "Fëanor", phonetic: "FEH-ah-nor", speechText: "Feh ah nor", tongue: "Quenya", meaning: "Spirit of Fire", tip: "The diaeresis on 'ë' separates the vowels: FEH-ah, not FEE-nor." },
  { word: "Cuiviénen", phonetic: "kwee-vee-EH-nen", speechText: "Kwee vee eh nen", tongue: "Quenya", meaning: "Waters of Awakening", tip: "Where the Firstborn Elves opened their eyes under Varda's stars." },
  { word: "Lúthien Tinúviel", phonetic: "LOO-thee-en ti-NOO-vee-el", speechText: "Loo thee en ti noo vee el", tongue: "Sindarin", meaning: "Enchantress · Nightingale", tip: "Soft 'th' as in 'thin', long flowing 'oo' vowels." },
  { word: "Eärendil", phonetic: "eh-AH-ren-dil", speechText: "Eh ah ren dil", tongue: "Quenya", meaning: "Lover of the Sea", tip: "Four crisp syllables: Eh-AH-ren-dil (bearer of the Morning Star Silmaril)." },
  { word: "Thangorodrim", phonetic: "thang-go-ROH-drim", speechText: "Thang go roh drim", tongue: "Sindarin", meaning: "Mountains of Tyranny", tip: "Roll the 'r' slightly; stress rests on 'ROH'." },
  { word: "Númenor", phonetic: "NOO-meh-nor", speechText: "Noo meh nor", tongue: "Quenya", meaning: "Westernesse (Land in the West)", tip: "Long 'ú' at the start; short form of Númenórë." },
  { word: "Olórin", phonetic: "oh-LOH-rin", speechText: "Oh loh rin", tongue: "Quenya", meaning: "Dreamer (Gandalf's True Name)", tip: "Root 'olos' means vision or waking dream — Gandalf's Valinor name." },
  { word: "Valaraukar", phonetic: "vah-lah-ROW-kar", speechText: "Vah lah row kar", tongue: "Quenya", meaning: "Demons of Might (Balrogs)", tip: "'au' is pronounced like 'ow' in 'now', never like 'aw'." },
  { word: "Telperion & Laurelin", phonetic: "tel-PEH-ree-on · LOW-reh-lin", speechText: "Tel peh ree on and Low reh lin", tongue: "Quenya", meaning: "Silver Tree & Song of Gold", tip: "Laurelin starts with 'LOW' (as in 'now'), not 'LOR'." },
  { word: "Galadriel", phonetic: "gah-LAH-dree-el", speechText: "Gah lah dree el", tongue: "Sindarin", meaning: "Maiden Crowned with Gleaming Garland", tip: "Given to her by Celeborn — her Quenya form is Alatáriel." },
];

export function ElvishPronunciationDeck() {
  const [speaking, setSpeaking] = useState<string | null>(null);

  const speak = (entry: ElvishEntry) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(entry.speechText);
    utter.rate = 0.86;
    utter.pitch = 0.95;
    utter.onstart = () => setSpeaking(entry.word);
    utter.onend = () => setSpeaking(null);
    utter.onerror = () => setSpeaking(null);
    window.speechSynthesis.speak(utter);
  };

  return (
    <section className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C261D] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A15A]">
            <Languages className="h-3.5 w-3.5" />
            Interactive Quenya &amp; Sindarin Coach
          </div>
          <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F1E9DA]">
            How to Pronounce Tolkien&apos;s Hardest Names (Click to Hear!)
          </h3>
        </div>
        <div className="rounded-lg border border-[#352E22] bg-[#080706] px-3 py-1.5 text-[11px] text-[#B6AC9A]">
          Golden Rule: <strong className="text-[#E7CA88]">ë</strong> is always spoken · <strong className="text-[#E7CA88]">c</strong> is always hard &ldquo;k&rdquo;
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ENTRIES.map((item) => {
          const isActive = speaking === item.word;
          return (
            <button
              key={item.word}
              type="button"
              onClick={() => speak(item)}
              className={`group rounded-xl border p-4 text-left transition ${
                isActive
                  ? "border-[#E7CA88] bg-[#C8A15A]/15 shadow-lg"
                  : "border-[#262119] bg-[#0D0B09] hover:border-[#C8A15A]/60 hover:bg-[#15120E]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-serif-display text-base font-bold text-[#F1E9DA] group-hover:text-[#E7CA88]">
                  {item.word}
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    isActive ? "bg-[#C8A15A] text-[#080706]" : "bg-[#1A1611] text-[#E7CA88]"
                  }`}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-1 font-mono text-xs font-semibold text-[#E7CA88]">{item.phonetic}</div>
              <div className="mt-1 text-[11px] text-[#9E9A90]">
                <span className="text-[#C8A15A]">{item.tongue}</span> · {item.meaning}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[#B6AC9A]">{item.tip}</p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
