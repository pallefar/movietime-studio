import type { Metadata } from "next";
import { SITE } from "@/lib/content";
import { ARDA_LANGUAGES } from "@/lib/languages-data";
import { LanguageAcademy } from "@/components/languages/LanguageAcademy";
import { ViralShareBar } from "@/components/ViralShareBar";
import { LeadMagnetStrip } from "@/components/LeadMagnetStrip";

export const metadata: Metadata = {
  title: "Learn Elvish & All 8 Tolkien Languages (Quenya, Sindarin, Khuzdul, Black Speech) — Free Duolingo-Style Academy",
  description:
    "Interactive Duolingo-style language trainer for all 8 languages of J.R.R. Tolkien's Middle-earth: Quenya, Sindarin, Khuzdul Dwarvish, Adûnaic, Black Speech, Rohirric, Entish & Westron — with audio, hearts, XP, Elvish Name Forger, Cirth Rune Engraver & Living Dictionary.",
  alternates: { canonical: `${SITE.url}/languages` },
  openGraph: {
    title: "Lingua Arda — Learn Quenya, Sindarin, Khuzdul & All 8 Tolkien Languages",
    description:
      "Duolingo-style interactive lessons with voice playback, Elvish Name Forger, Cirth Rune Transliterator & 8-tongue Living Dictionary.",
    images: [{ url: "/images/plates/doriath.jpg", width: 1376, height: 768, alt: "Lingua Arda — Learn All 8 Tolkien Languages" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/images/plates/doriath.jpg"],
  },
};

const FAMILY_BRANCHES = [
  {
    root: "Primitive Quendian (Cuiviénen · YT 1050)",
    color: "#E7CA88",
    children: ["Quenya (Valinor High-Elven)", "Telerin (Sea-Elves of Alqualondë)", "Sindarin (Grey-Elven of Beleriand & Rivendell)"],
  },
  {
    root: "Aulë's Secret Tongue (Years of the Trees)",
    color: "#F59E0B",
    children: ["Khuzdul (Dwarvish · Triconsonantal K-Z-D Roots)", "Angerthas Cirth (Carved Stone Runes)"],
  },
  {
    root: "Mannish Tongues (Awakening of Men · FA 1)",
    color: "#C8A15A",
    children: ["Adûnaic (Imperial Númenor)", "Westron & Hobbitish (Common Speech · Maura Labingi)", "Rohirric (Riders of the Mark · Old English Echo)"],
  },
  {
    root: "Ancient Forest & Shadow Constructions",
    color: "#EF4444",
    children: ["Old Entish (Yavanna's Shepherds of the Trees)", "Black Speech of Mordor (Forged by Sauron for the One Ring)"],
  },
];

export default function LanguagesPage() {
  const courseLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: "Lingua Arda — Interactive Middle-earth Language Academy",
    description:
      "Free interactive Duolingo-style lessons covering Quenya, Sindarin, Khuzdul, Adûnaic, Black Speech, Rohirric, Entish, and Westron.",
    provider: { "@type": "Organization", name: SITE.name, sameAs: SITE.url },
    isAccessibleForFree: true,
    hasCourseInstance: ARDA_LANGUAGES.map((l) => ({
      "@type": "CourseInstance",
      name: `${l.name} (${l.nativeName})`,
      courseMode: "online",
    })),
  };

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "Which Tolkien Elvish language should I learn first: Quenya or Sindarin?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Start with Quenya if you love The Silmarillion, Valinor, and crisp Finnish/Latin-style grammar; start with Sindarin if you want the everyday Elvish spoken in Rivendell, Lothlórien, and the Lord of the Rings films.",
        },
      },
      {
        "@type": "Question",
        name: "How many languages did J.R.R. Tolkien invent for Middle-earth?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Tolkien sketched over 15 languages and dialects, with Quenya and Sindarin developed to full grammatical depth alongside Khuzdul (Dwarvish), Adûnaic (Númenórean), Black Speech, Rohirric, Entish, and Westron.",
        },
      },
    ],
  };

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-5 py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(courseLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />

      <div className="max-w-3xl">
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
          Lingua Arda · Free Interactive Language Academy
        </div>
        <h1 className="font-serif-display mt-2 text-4xl font-bold leading-tight text-[#F1E9DA] md:text-5xl">
          Learn All 8 Languages of Tolkien&apos;s Universe — Duolingo Style
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#D0C6B4]">
          Master <strong>Quenya</strong>, <strong>Sindarin</strong>, <strong>Khuzdul</strong>,{" "}
          <strong>Adûnaic</strong>, <strong>Black Speech</strong>, <strong>Rohirric</strong>,{" "}
          <strong>Entish</strong>, and <strong>Westron</strong> with voice audio, hearts, combos, word-bank builders, an{" "}
          <strong>Elvish Name Forger</strong>, and a live <strong>Cirth Rune Engraver</strong>.
        </p>
      </div>

      <ViralShareBar
        title="Learn All 8 Tolkien Languages (Quenya, Sindarin, Khuzdul, Black Speech) Free!"
        text="Just started learning Quenya, Sindarin & Dwarvish Khuzdul in this free Duolingo-style Middle-earth Language Academy (with an Elvish Name Forger + Cirth Rune Studio!):"
        path="/languages"
      />

      {/* Master Interactive Academy (Courses + Name Forger + Runes + Dictionary) */}
      <LanguageAcademy />

      {/* Linguistic Family Tree of Arda */}
      <section className="rounded-2xl border border-[#2C261D] bg-[#110F0C] p-6 shadow-xl">
        <div className="text-xs font-bold uppercase tracking-widest text-[#C8A15A]">
          Tolkien&apos;s Philological Architecture (Letter #165 &amp; #297)
        </div>
        <h2 className="font-serif-display mt-1 text-2xl font-bold text-[#F1E9DA]">
          How Every Language in Arda Evolved
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {FAMILY_BRANCHES.map((branch) => (
            <div key={branch.root} className="rounded-xl border border-[#262119] bg-[#0C0A08] p-4">
              <div className="flex items-center gap-2 text-xs font-bold" style={{ color: branch.color }}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: branch.color }} />
                {branch.root}
              </div>
              <ul className="mt-2.5 space-y-1.5 pl-4 text-xs text-[#D8CEBC]">
                {branch.children.map((ch) => (
                  <li key={ch} className="list-disc">
                    {ch}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <LeadMagnetStrip
        source="language-academy"
        headline="Mastered Your First Unit? Claim the Free 17-Page Collector's Art Book"
        subheadline="Pair your Elvish & Dwarvish study with our widescreen illustrated Silmarillion art book PDF + 10 HD wallpapers."
      />
    </div>
  );
}
