"use client";

import { useState } from "react";
import { Check, Copy, Feather } from "lucide-react";

const RUNE_MAP: Record<string, string> = {
  a: "ᚨ", b: "ᛒ", c: "ᚲ", d: "ᛞ", e: "ᛖ", f: "ᚠ", g: "ᚷ", h: "ᚺ", i: "ᛁ",
  j: "ᛃ", k: "ᚲ", l: "ᛚ", m: "ᛗ", n: "ᚾ", o: "ᛟ", p: "ᛈ", q: "ᚲᚹ", r: "ᚱ",
  s: "ᛊ", t: "ᛏ", u: "ᚢ", v: "ᚹ", w: "ᚹ", x: "ᚲᛊ", y: "ᛇ", z: "ᛉ",
  th: "ᚦ", ng: "ᛜ", ch: "ᚲᚺ", sh: "ᛊᚺ",
};

function toCirthRunes(input: string): string {
  const lower = input.toLowerCase();
  let out = "";
  let i = 0;
  while (i < lower.length) {
    const pair = lower.slice(i, i + 2);
    if (RUNE_MAP[pair]) {
      out += RUNE_MAP[pair];
      i += 2;
      continue;
    }
    const ch = lower[i];
    if (ch === " ") out += " ᛫ ";
    else if (RUNE_MAP[ch]) out += RUNE_MAP[ch];
    else if (/[0-9!?.,'-]/.test(ch)) out += ch;
    i += 1;
  }
  return out;
}

const PRESETS = [
  "Speak friend and enter",
  "Baruk Khazad",
  "Elen sila lumenn omentielvo",
  "One Ring to rule them all",
  "Chronicles of Arda",
];

export function RuneScriptStudio() {
  const [text, setText] = useState("Speak friend and enter");
  const [copied, setCopied] = useState(false);

  const runes = toCirthRunes(text || "Arda");

  const copyRunes = async () => {
    try {
      await navigator.clipboard.writeText(runes);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="rounded-2xl border border-[#252836] bg-[#12141B] p-6 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252836] pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <Feather className="h-3.5 w-3.5" />
            Live Angerthas Cirth &amp; Illuminated Inscription Studio
          </div>
          <h3 className="font-serif-display mt-0.5 text-2xl font-bold text-[#F4EFE6]">
            Engrave Any Phrase in Dwarven Cirth Runes &amp; Valinor Calligraphy
          </h3>
        </div>

        <button
          type="button"
          onClick={copyRunes}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8A253] px-4 py-2 text-xs font-bold text-[#0B0C10] hover:bg-[#E8C97A]"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Runes Copied!" : "Copy Unicode Runes"}
        </button>
      </div>

      <div className="mt-5">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type any English, Quenya, Sindarin, or Khuzdul phrase..."
          className="w-full rounded-xl border border-[#2C3042] bg-[#0B0C10] px-4 py-3 text-sm text-[#F4EFE6] placeholder:text-[#767268] focus:border-[#C8A253] focus:outline-none"
        />
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setText(p)}
              className="rounded-lg border border-[#252836] bg-[#161923] px-2.5 py-1 text-[11px] text-[#BEB9AF] hover:border-[#C8A253] hover:text-[#E8C97A]"
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Live Engraved Plates */}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#C8A253]/45 bg-gradient-to-br from-[#1B1D27] to-[#0B0C10] p-6">
          <div className="text-[10px] font-bold uppercase tracking-widest text-[#C8A253]">
            Angerthas Cirth · Khazad-dûm Stone Runes
          </div>
          <div className="mt-4 break-words text-3xl leading-relaxed tracking-widest text-[#E8C97A] md:text-4xl">
            {runes}
          </div>
          <div className="mt-4 text-[11px] text-[#8F8B82]">
            Carved in the tradition of Daeron of Doriath &amp; Balin&apos;s Tomb in Moria (uses real Elder Futhark/Cirth Unicode glyphs).
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-[#1C1210] via-[#120E12] to-[#0B0C10] p-6">
          <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
            Fiery Ring-Script · Illuminated Valinor Mode
          </div>
          <div className="font-serif-display mt-4 break-words text-2xl italic leading-relaxed tracking-wide text-amber-200 drop-shadow-[0_0_12px_rgba(245,158,11,0.55)] md:text-3xl">
            ✦ {text || "Arda"} ✦
          </div>
          <div className="mt-4 text-[11px] text-[#9E9A90]">
            Fëanor invented the flowing Tengwar script in Valinor (YT 1250) — later adapted by both Elves and Sauron&apos;s Ring-verse!
          </div>
        </div>
      </div>
    </div>
  );
}
