import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { parseBookBuffer, splitTextIntoChapters } from "@/lib/book-parser";
import { DATA_ROOT, toRelativeMediaPath } from "@/lib/paths";
import { routeImageGeneration, routeTextGeneration } from "@/lib/providers/router";
import type { AspectRatio, VisualStyleGuide } from "@/lib/types";

export interface AnalyzedCharacterProfile {
  name: string;
  role: string;
  looks: string;
  acts: string;
  talks: string;
  wardrobe: string;
  voiceId: string;
  previewImage?: string;
}

export interface BookAnalysisResult {
  title: string;
  author: string;
  genre: string;
  logline: string;
  aspectRatio: AspectRatio;
  recommendedEpisodes: number;
  totalWords: number;
  chapterCount: number;
  detectedCharacters: string[];
  castProfiles: AnalyzedCharacterProfile[];
  themes: string[];
  visualStyleGuide: VisualStyleGuide;
  chapters: Array<{ title: string; content: string; wordCount: number }>;
  providerUsed: string;
}

const VOICE_PRESETS = ["Kore", "Puck", "Charon", "Fenrir", "Aoede", "Orus"];

function tryParseJson<T>(raw: string): T | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

function inferGenreAndStyle(text: string): {
  genre: string;
  aspectRatio: AspectRatio;
  themes: string[];
  visualStyleGuide: VisualStyleGuide;
} {
  const lower = text.toLowerCase();
  if (/(starship|galaxy|quantum|android|cyber|orbit|planet|colony)/i.test(lower)) {
    return {
      genre: "Sci-Fi Drama",
      aspectRatio: "2.39:1",
      themes: ["Discovery", "Survival", "Humanity & Technology"],
      visualStyleGuide: {
        cinematography: "Anamorphic wide framing, deliberate slow dolly moves",
        colorPalette: "Mineral slate, brushed steel, warm tungsten instrument glow",
        lightingStyle: "High-contrast practical light with crisp rim separation",
        lensAndFilm: "35mm anamorphic prime, fine organic film texture",
        directorNotes: "Ground futuristic spaces in tactile, lived-in realism.",
      },
    };
  }
  if (/(kingdom|sword|dragon|magic|prophecy|throne|sorcer|valar|elves|silmaril|morgoth)/i.test(lower)) {
    return {
      genre: "Epic Mythic Fantasy",
      aspectRatio: "2.39:1",
      themes: ["Creation & Destiny", "Power & Pride", "Mythic Journey"],
      visualStyleGuide: {
        cinematography: "Sweeping crane establishing shots paired with intimate 35mm close-ups",
        colorPalette: "Luminous gold, deep forest moss, obsidian shadow, silver mist",
        lightingStyle: "Naturalistic daylight and dramatic chiaroscuro torchlight",
        lensAndFilm: "Large-format 65mm cinema aesthetic, rich shadow detail",
        directorNotes: "Keep wardrobe fabrics, armor patina, and mythic scale consistent.",
      },
    };
  }
  if (/(detective|murder|harbor|fog|mystery|vault|clue|shadow|observatory)/i.test(lower)) {
    return {
      genre: "Noir Mystery Thriller",
      aspectRatio: "2.39:1",
      themes: ["Hidden Truth", "Trust & Betrayal", "Atmospheric Suspense"],
      visualStyleGuide: {
        cinematography: "Measured Steadicam tracking, architectural compositions",
        colorPalette: "Rain-soaked charcoal, warm sodium amber, muted brass",
        lightingStyle: "Motivated window shafts, wet reflections, low-key shadows",
        lensAndFilm: "35mm Cooke spherical, subtle halation on practical lamps",
        directorNotes: "Let framing and silence build tension before dialogue lands.",
      },
    };
  }
  return {
    genre: "Prestige Literary Drama",
    aspectRatio: "16:9",
    themes: ["Character Study", "Memory", "Transformation"],
    visualStyleGuide: {
      cinematography: "Naturalistic 35mm framing with expressive close-ups",
      colorPalette: "Warm ivory daylight, muted terracotta, deep walnut shadows",
      lightingStyle: "Soft directional window light, authentic location ambience",
      lensAndFilm: "35mm Kodak Vision3 250D aesthetic, natural skin tones",
      directorNotes: "Prioritize emotional continuity and quiet human moments.",
    },
  };
}

function extractCastProfilesLocally(
  chapters: Array<{ content: string }>,
  genre: string
): AnalyzedCharacterProfile[] {
  const fullText = chapters
    .slice(0, 12)
    .map((c) => c.content)
    .join("\n\n");

  const nonPersonWords = new Set([
    "The", "And", "But", "Chapter", "Part", "When", "Then", "They", "There",
    "This", "That", "With", "From", "Into", "Over", "Under", "After", "Before",
    "She", "His", "Her", "You", "One", "Two", "What", "Where", "Why", "How",
    "Prologue", "Epilogue", "Rain", "Fog", "Every", "Below", "Above", "Listen",
    "Pier", "Harbor", "District", "Observatory", "Grand", "Old", "Street",
    "City", "North", "South", "East", "West", "Night", "Dawn", "Monday",
    "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
    "Glass", "Illustrated", "Contents", "Foreword", "Preface", "Appendix",
  ]);

  const scoreMap = new Map<string, number>();

  const actionRegex =
    /\b([A-Z][a-z]{2,}(?:[ ]+[A-Z][a-z]{2,})?)[ ]+(?:said|whispered|asked|replied|muttered|shouted|turned|lowered|gripped|wiped|walked|stepped|looked|stared|smiled|nodded|paused|answered|exclaimed|spoke|sang)\b/g;
  let m: RegExpExecArray | null;
  while ((m = actionRegex.exec(fullText)) !== null) {
    const name = m[1].trim();
    const parts = name.split(" ");
    if (!parts.some((p) => nonPersonWords.has(p))) {
      scoreMap.set(name, (scoreMap.get(name) || 0) + 5);
    }
  }

  const twoWordRegex = /\b([A-Z][a-z]{2,}[ ]+[A-Z][a-z]{2,})\b/g;
  while ((m = twoWordRegex.exec(fullText)) !== null) {
    const name = m[1].trim();
    const parts = name.split(" ");
    if (!parts.some((p) => nonPersonWords.has(p))) {
      scoreMap.set(name, (scoreMap.get(name) || 0) + 3);
    }
  }

  const titledRegex =
    /\b(?:The[ ]+([A-Z][a-z]{3,})|(?:Captain|Doctor|Dr\.|Professor|Lord|Lady|Inspector|King|Queen)[ ]+([A-Z][a-z]{2,}))\b/g;
  while ((m = titledRegex.exec(fullText)) !== null) {
    const full = m[0].trim();
    const tail = (m[1] || m[2] || "").trim();
    if (tail && !nonPersonWords.has(tail)) {
      scoreMap.set(full, (scoreMap.get(full) || 0) + 3);
    }
  }

  const sortedRaw = [...scoreMap.entries()].sort((a, b) => b[1] - a[1]);
  const merged = new Map<string, number>();
  for (const [name, score] of sortedRaw) {
    const existingFull = [...merged.keys()].find(
      (k) => k.includes(" ") && k.split(" ")[0] === name
    );
    if (existingFull) {
      merged.set(existingFull, (merged.get(existingFull) || 0) + score);
    } else {
      merged.set(name, (merged.get(name) || 0) + score);
    }
  }

  const topNames = [...merged.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name]) => name);

  const finalNames =
    topNames.length > 0 ? topNames : ["Protagonist", "Confidant"];

  const sentences = fullText
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean);

  return finalNames.map((name, idx) => {
    const firstToken = name.startsWith("The ") ? name : name.split(" ")[0];
    const matching = sentences.filter((s) => s.includes(firstToken)).slice(0, 3);
    const hasWhisper = matching.some((s) => /whisper|quiet|soft/i.test(s));
    const hasCoat = matching.some((s) =>
      /coat|jacket|cloak|satchel|leather/i.test(s)
    );
    const role =
      idx === 0
        ? "Lead"
        : idx === 1
          ? "Co-Lead"
          : name.startsWith("The ")
            ? "Antagonist / Enigmatic Figure"
            : "Supporting";

    const looks = hasCoat
      ? `Distinctive ${genre.toLowerCase()} silhouette; expressive eyes, sharp features, practical weathered outerwear noted in the text.`
      : `Grounded photorealistic facial structure, memorable hair silhouette, expressive gaze tailored to ${genre.toLowerCase()}.`;

    const acts =
      matching.length > 0
        ? `Alert, deliberate, and observant. Driven by the stakes in: "${matching[0].slice(0, 140)}"`
        : `Composed under pressure, moves with quiet intent and guards emotions until key turning points.`;

    const talks = hasWhisper
      ? `Measured, hushed, and intimate cadence; chooses words carefully with calm urgency.`
      : idx === 0
        ? `Clear, resolute, and articulate; speaks with restrained intensity and precision.`
        : `Grounded, steady rhythm; pragmatic phrasing with subtle underlying tension.`;

    const wardrobe =
      idx === 0
        ? "Weathered dark wool coat, layered textured shirt, functional heirloom accessories"
        : idx === 1
          ? "Structured slate jacket, worn leather satchel, muted utility tones"
          : "Tailored dark silhouette with understated period/genre accents";

    return {
      name,
      role,
      looks,
      acts,
      talks,
      wardrobe,
      voiceId: VOICE_PRESETS[idx % VOICE_PRESETS.length],
    };
  });
}

async function runAnalysisPipeline(
  input: {
    fileBuffer?: Buffer;
    fileName?: string;
    rawText?: string;
    title?: string;
    author?: string;
  },
  emit: (percent: number, step: string, detail: string) => void
): Promise<BookAnalysisResult> {
  emit(10, "Parsing manuscript", "Extracting text and detecting chapter boundaries...");

  let title = input.title || "Untitled Book";
  let author = input.author || "";
  let chapters: Array<{ title: string; content: string; wordCount: number }> = [];

  if (input.fileBuffer && input.fileName) {
    const parsed = await parseBookBuffer(input.fileBuffer, input.fileName);
    title = parsed.title || input.fileName.replace(/\.[^.]+$/, "");
    author = parsed.author || "";
    chapters = parsed.chapters;
  } else if (input.rawText?.trim()) {
    chapters = splitTextIntoChapters(input.rawText, title);
  }

  if (chapters.length === 0) {
    throw new Error("Could not extract readable chapters from this book.");
  }

  const totalWords = chapters.reduce((s, c) => s + c.wordCount, 0);
  emit(
    28,
    "Analyzing narrative & visual tone",
    `Parsed ${chapters.length} chapters (${totalWords.toLocaleString()} words). Detecting genre, themes, and camera language...`
  );

  const sampleText = chapters
    .slice(0, 5)
    .map((c) => `${c.title}\n${c.content.slice(0, 1400)}`)
    .join("\n\n");

  const fallback = inferGenreAndStyle(sampleText);

  emit(
    45,
    "Breaking down cast profiles",
    "Extracting characters and analyzing how each one looks, acts, and talks..."
  );

  const localCast = extractCastProfilesLocally(chapters, fallback.genre);
  const firstSummary = chapters[0].content
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .slice(0, 2)
    .join(" ")
    .slice(0, 240);

  let analysis: BookAnalysisResult = {
    title,
    author,
    genre: fallback.genre,
    logline:
      firstSummary ||
      `A multi-episode cinematic adaptation of "${title}" across ${chapters.length} chapters.`,
    aspectRatio: fallback.aspectRatio,
    recommendedEpisodes: Math.max(1, Math.min(8, Math.ceil(chapters.length / 2))),
    totalWords,
    chapterCount: chapters.length,
    detectedCharacters: localCast.map((c) => c.name),
    castProfiles: localCast,
    themes: fallback.themes,
    visualStyleGuide: fallback.visualStyleGuide,
    chapters,
    providerUsed: "local-literary-analyzer",
  };

  try {
    const aiRes = await routeTextGeneration({
      systemPrompt:
        "You are a development executive, casting director, and literary analyst adapting a book into a prestige movie series. Break down every key character's exact appearance (looks), behavior/mannerisms (acts), and voice/speech patterns (talks). Return strict JSON.",
      userPrompt: `Analyze this book excerpt and return JSON:
{
  "title": "refined book title",
  "author": "author if mentioned else empty string",
  "genre": "concise cinematic genre",
  "logline": "1-2 sentence prestige series pitch",
  "aspectRatio": "16:9" | "2.39:1" | "9:16",
  "recommendedEpisodes": 4,
  "castProfiles": [
    {
      "name": "Character Full Name",
      "role": "Lead | Co-Lead | Antagonist | Supporting",
      "looks": "Age, face, hair, build, posture, distinctive visual features",
      "acts": "Personality, body language, habits, emotional demeanor, core motivation",
      "talks": "Voice quality, cadence, vocabulary, accent/diction, emotional tone",
      "wardrobe": "Signature outfit and recurring accessories",
      "voiceId": "Kore | Puck | Charon | Fenrir | Aoede | Orus"
    }
  ],
  "themes": ["Theme 1", "Theme 2", "Theme 3"],
  "visualStyleGuide": {
    "cinematography": "...",
    "colorPalette": "...",
    "lightingStyle": "...",
    "lensAndFilm": "...",
    "directorNotes": "..."
  }
}

FILENAME TITLE: ${title}
TOTAL CHAPTERS: ${chapters.length} (${totalWords} words)
EXCERPT:
${sampleText.slice(0, 6500)}`,
      jsonMode: true,
    });

    if (aiRes?.text) {
      const parsed = tryParseJson<Partial<BookAnalysisResult>>(aiRes.text);
      if (parsed) {
        const castProfiles = parsed.castProfiles?.length
          ? parsed.castProfiles
          : analysis.castProfiles;
        analysis = {
          ...analysis,
          title: parsed.title || analysis.title,
          author: parsed.author ?? analysis.author,
          genre: parsed.genre || analysis.genre,
          logline: parsed.logline || analysis.logline,
          aspectRatio: parsed.aspectRatio || analysis.aspectRatio,
          recommendedEpisodes:
            parsed.recommendedEpisodes || analysis.recommendedEpisodes,
          castProfiles,
          detectedCharacters: castProfiles.map((c) => c.name),
          themes: parsed.themes?.length ? parsed.themes : analysis.themes,
          visualStyleGuide: parsed.visualStyleGuide
            ? { ...analysis.visualStyleGuide, ...parsed.visualStyleGuide }
            : analysis.visualStyleGuide,
          providerUsed: aiRes.providerUsed,
        };
      }
    }
  } catch {
    // Gracefully keep local analysis
  }

  // Generate visual character preview images so the user can review every character visually before creating video
  const previewDir = path.join(DATA_ROOT, "previews");
  fs.mkdirSync(previewDir, { recursive: true });
  const totalCast = analysis.castProfiles.length;
  for (let i = 0; i < totalCast; i++) {
    const ch = analysis.castProfiles[i];
    const pct = 60 + Math.round(((i + 1) / Math.max(1, totalCast)) * 35);
    emit(
      pct,
      `Creating character portrait (${i + 1}/${totalCast})`,
      `Rendering visual reference for ${ch.name} (${ch.role})...`
    );
    try {
      const imgRes = await routeImageGeneration({
        prompt: `${analysis.visualStyleGuide.cinematography}. Character portrait concept plate for ${ch.name} (${ch.role}). Appearance: ${ch.looks}. Wardrobe: ${ch.wardrobe}. Lighting: ${analysis.visualStyleGuide.lightingStyle}.`,
        outputAbsPath: path.join(previewDir, `cast_${uuidv4()}.svg`),
        aspectRatio: "16:9",
        label: `${ch.name} · ${ch.role}`,
        subtitle: ch.looks,
      });
      ch.previewImage = toRelativeMediaPath(imgRes.absPath);
    } catch {
      // Non-fatal; character can still be generated in Continuity stage
    }
  }

  emit(100, "Analysis complete", "Ready for your review before creating the project.");
  return analysis;
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  const wantStream = url.searchParams.get("stream") === "1";

  const contentType = req.headers.get("content-type") || "";
  let input: {
    fileBuffer?: Buffer;
    fileName?: string;
    rawText?: string;
    title?: string;
    author?: string;
  } = {};

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Missing book file." }, { status: 400 });
      }
      input = {
        fileBuffer: Buffer.from(await file.arrayBuffer()),
        fileName: file.name,
      };
    } else {
      const body = (await req.json()) as {
        text?: string;
        title?: string;
        author?: string;
      };
      if (!body.text?.trim()) {
        return NextResponse.json({ error: "Book text is empty." }, { status: 400 });
      }
      input = {
        rawText: body.text,
        title: body.title,
        author: body.author,
      };
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 }
    );
  }

  if (!wantStream) {
    try {
      const analysis = await runAnalysisPipeline(input, () => {});
      return NextResponse.json({ analysis });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Analysis failed" },
        { status: 500 }
      );
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
      };
      try {
        const analysis = await runAnalysisPipeline(
          input,
          (percent, step, detail) => {
            send({ type: "progress", percent, step, detail });
          }
        );
        send({ type: "complete", analysis });
      } catch (err) {
        send({
          type: "error",
          error: err instanceof Error ? err.message : "Analysis failed",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
