import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DATA_ROOT } from "@/lib/paths";

export const runtime = "nodejs";

export interface TranslationTrackOption {
  code: string;
  label: string;
  nativeLabel: string;
  audioPath?: string; // relative to data/
  hasAudio: boolean;
  hasCaptions: boolean;
}

const KNOWN_LANGUAGES: Array<{ code: string; label: string; nativeLabel: string }> = [
  { code: "es", label: "Spanish", nativeLabel: "Español" },
  { code: "fr", label: "French", nativeLabel: "Français" },
  { code: "de", label: "German", nativeLabel: "Deutsch" },
  { code: "pt", label: "Portuguese", nativeLabel: "Português" },
  { code: "it", label: "Italian", nativeLabel: "Italiano" },
  { code: "ja", label: "Japanese", nativeLabel: "日本語" },
  { code: "zh", label: "Mandarin Chinese", nativeLabel: "中文" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी" },
  { code: "ko", label: "Korean", nativeLabel: "한국어" },
  { code: "ru", label: "Russian", nativeLabel: "Русский" },
  { code: "ar", label: "Arabic", nativeLabel: "العربية" },
  { code: "pl", label: "Polish", nativeLabel: "Polski" },
  { code: "nl", label: "Dutch", nativeLabel: "Nederlands" },
];

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const langQuery = searchParams.get("lang");

  const dataRoot = DATA_ROOT;
  const projDir = path.join(dataRoot, "projects", id);
  const transRoot = path.join(projDir, "youtube_release", "translations");

  // If a specific language's captions JSON is requested, return the timed cues directly
  if (langQuery && /^[a-z0-9_-]{2,12}$/i.test(langQuery)) {
    const capFile = path.join(transRoot, langQuery, "captions_full.json");
    if (fs.existsSync(capFile)) {
      const cues = JSON.parse(fs.readFileSync(capFile, "utf8"));
      return NextResponse.json({ code: langQuery, cues });
    }
    return NextResponse.json({ code: langQuery, cues: [] });
  }

  const tracks: TranslationTrackOption[] = [
    {
      code: "en-male",
      label: "English — British Male Chronicler",
      nativeLabel: "EN · Male",
      hasAudio: true,
      hasCaptions: true,
    },
  ];

  // Alternate English Female Narrator track
  const altFemRel = `projects/${id}/exports/part1_full_alt_narrator_ethereal_female.m4a`;
  if (fs.existsSync(path.join(dataRoot, altFemRel))) {
    tracks.push({
      code: "en-female",
      label: "English — Ethereal Female Narrator",
      nativeLabel: "EN · Female",
      audioPath: altFemRel,
      hasAudio: true,
      hasCaptions: true,
    });
  }

  // Scan translated language directories
  for (const meta of KNOWN_LANGUAGES) {
    const dir = path.join(transRoot, meta.code);
    const capExists = fs.existsSync(path.join(dir, "captions_full.json"));
    const audRel = `projects/${id}/youtube_release/translations/${meta.code}/audio_full.m4a`;
    const audExists = fs.existsSync(path.join(dataRoot, audRel));
    if (capExists || audExists) {
      tracks.push({
        code: meta.code,
        label: `${meta.label} (${meta.nativeLabel})`,
        nativeLabel: `${meta.code.toUpperCase()} · ${meta.nativeLabel}`,
        audioPath: audExists ? audRel : undefined,
        hasAudio: audExists,
        hasCaptions: capExists,
      });
    }
  }

  return NextResponse.json({ tracks });
}
