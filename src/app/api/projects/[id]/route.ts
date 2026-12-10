import { NextResponse } from "next/server";
import {
  deleteProject,
  getProject,
  getProjectBundle,
  upsertCharacter,
  upsertEpisode,
  upsertLocation,
  upsertProject,
  upsertProp,
  upsertShot,
} from "@/lib/db";
import type {
  CharacterAsset,
  Episode,
  LocationAsset,
  Project,
  PropAsset,
  Shot,
} from "@/lib/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const bundle = await getProjectBundle(id);
  if (!bundle) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  return NextResponse.json(bundle);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const existing = await getProject(id);
  if (!existing) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  try {
    const body = (await req.json()) as {
      entity: "project" | "episode" | "character" | "location" | "prop" | "shot";
      data: Record<string, unknown>;
    };

    if (body.entity === "project") {
      await upsertProject({
        ...existing,
        ...(body.data as Partial<Project>),
        id,
        updatedAt: new Date().toISOString(),
      });
    } else if (body.entity === "episode") {
      await upsertEpisode({ ...(body.data as unknown as Episode), projectId: id });
    } else if (body.entity === "character") {
      await upsertCharacter({
        ...(body.data as unknown as CharacterAsset),
        projectId: id,
      });
    } else if (body.entity === "location") {
      await upsertLocation({
        ...(body.data as unknown as LocationAsset),
        projectId: id,
      });
    } else if (body.entity === "prop") {
      await upsertProp({ ...(body.data as unknown as PropAsset), projectId: id });
    } else if (body.entity === "shot") {
      await upsertShot({ ...(body.data as unknown as Shot), projectId: id });
    } else {
      return NextResponse.json(
        { error: "Unsupported entity type" },
        { status: 400 }
      );
    }

    return NextResponse.json(await getProjectBundle(id));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update project" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  await deleteProject(id);
  return NextResponse.json({ ok: true });
}
