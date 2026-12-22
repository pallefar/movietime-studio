import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { DEFAULT_SERIES_PACKAGING, listProjects, upsertProject } from "@/lib/db";
import type { AspectRatio, Project, SeriesPackaging, StudioStage, VisualStyleGuide } from "@/lib/types";

export async function GET() {
  try {
    return NextResponse.json({ projects: await listProjects() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list projects" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      title?: string;
      author?: string;
      genre?: string;
      aspectRatio?: AspectRatio;
      logline?: string;
      visualStyleGuide?: Partial<VisualStyleGuide>;
      seriesPackaging?: Partial<SeriesPackaging>;
      initialStage?: StudioStage;
    };
    const now = new Date().toISOString();
    const project: Project = {
      id: uuidv4(),
      title: (body.title || "Untitled Book Series").trim(),
      author: (body.author || "").trim(),
      logline: (body.logline || "").trim(),
      genre: (body.genre || "Cinematic Sci-Fi Drama").trim(),
      aspectRatio: body.aspectRatio || "16:9",
      visualStyleGuide: {
        cinematography:
          "Anamorphic 35mm cinema, shallow depth of field, motivated camera movement",
        colorPalette:
          "Deep obsidian shadows, cool teal midtones, warm tungsten highlights",
        lightingStyle:
          "High-contrast cinematic chiaroscuro with volumetric atmosphere",
        lensAndFilm: "35mm Cooke Anamorphic, fine 35mm film grain",
        directorNotes:
          "Keep facial identity, wardrobe, and lighting 100% locked across every shot.",
        ...(body.visualStyleGuide || {}),
      },
      seriesPackaging: {
        ...DEFAULT_SERIES_PACKAGING,
        ...(body.seriesPackaging || {}),
      },
      stage: body.initialStage || "ingest",
      createdAt: now,
      updatedAt: now,
    };
    await upsertProject(project);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create project" },
      { status: 500 }
    );
  }
}
