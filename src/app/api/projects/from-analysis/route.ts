import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import type { AnalyzedCharacterProfile } from "@/app/api/projects/analyze-book/route";
import { buildChapterRecords } from "@/lib/book-parser";
import {
  DEFAULT_SERIES_PACKAGING,
  replaceChapters,
  upsertCharacter,
  upsertProject,
} from "@/lib/db";
import { generateSeriesBible } from "@/lib/pipeline";
import type {
  AspectRatio,
  Project,
  SeriesPackaging,
  VisualStyleGuide,
} from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      title: string;
      author?: string;
      genre?: string;
      logline?: string;
      aspectRatio?: AspectRatio;
      visualStyleGuide?: VisualStyleGuide;
      seriesPackaging?: Partial<SeriesPackaging>;
      castProfiles?: AnalyzedCharacterProfile[];
      chapters: Array<{ title: string; content: string; wordCount: number }>;
      autoGenerateBible?: boolean;
    };

    if (!body.chapters?.length) {
      return NextResponse.json(
        { error: "At least one parsed chapter is required." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const project: Project = {
      id: uuidv4(),
      title: (body.title || "Untitled Book Series").trim(),
      author: (body.author || "").trim(),
      logline: (body.logline || "").trim(),
      genre: (body.genre || "Prestige Literary Drama").trim(),
      aspectRatio: body.aspectRatio || "16:9",
      visualStyleGuide: body.visualStyleGuide || {
        cinematography: "Naturalistic 35mm framing with deliberate camera moves",
        colorPalette:
          "Warm ivory highlights, muted earth midtones, deep charcoal shadows",
        lightingStyle: "Motivated directional light with natural film contrast",
        lensAndFilm: "35mm Cooke prime, fine film grain",
        directorNotes:
          "Keep facial identity, wardrobe, and lighting locked across every shot.",
      },
      seriesPackaging: {
        ...DEFAULT_SERIES_PACKAGING,
        ...(body.seriesPackaging || {}),
      },
      stage: "ingest",
      createdAt: now,
      updatedAt: now,
    };

    await upsertProject(project);
    const records = buildChapterRecords(project.id, body.chapters);
    await replaceChapters(project.id, records);

    // Pre-seed the Continuity Bible with every analyzed character's Look / Act / Talk breakdown
    if (body.castProfiles?.length) {
      for (const profile of body.castProfiles) {
        if (!profile.name?.trim()) continue;
        await upsertCharacter({
          id: uuidv4(),
          projectId: project.id,
          name: profile.name.trim(),
          role: profile.role || "Supporting",
          bio: profile.acts || "",
          promptDna: profile.looks || "",
          wardrobe: profile.wardrobe || "",
          voiceProfile: {
            voiceId: profile.voiceId || "Kore",
            tone: profile.talks || "Natural, cinematic",
            pace: "normal",
            pitch: "medium",
          },
          referenceImages: profile.previewImage
            ? { front: profile.previewImage }
            : {},
          locked: true,
        });
      }
    }

    if (body.autoGenerateBible) {
      await generateSeriesBible(project.id).catch(() => {});
    }

    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to create project from analysis",
      },
      { status: 500 }
    );
  }
}
