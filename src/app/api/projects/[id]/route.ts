import { NextResponse } from "next/server";
import {
  deleteProject,
  getProject,
  getProjectBundle,
  getShot,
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
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const url = new URL(req.url);
  const slim = url.searchParams.get("slim") === "1";
  const episodeId = url.searchParams.get("episodeId") || undefined;
  const includeManuscript = url.searchParams.get("includeManuscript") === "1";
  const bundle = await getProjectBundle(id, { slim, episodeId, includeManuscript });
  if (!bundle) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  return NextResponse.json(bundle);
}

/** The slim bundle blanks and shortens prompts, so a shot edited in the browser must not overwrite the full text. */
function restoreShortenedPrompts(incoming: Shot, stored: Shot | null): Shot {
  if (!stored) return incoming;
  const full = new Map((stored.keyframes || []).map((k) => [k.id, k.prompt]));
  return {
    ...incoming,
    compiledPrompt: incoming.compiledPrompt || stored.compiledPrompt,
    keyframes: incoming.keyframes?.map((k) => {
      const prompt = full.get(k.id);
      const shortened = k.prompt?.endsWith("…") && prompt?.startsWith(k.prompt.slice(0, -1));
      return shortened ? { ...k, prompt: prompt! } : k;
    }),
  };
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
  const returnEntityOnly = new URL(req.url).searchParams.get("returnEntityOnly") === "1";

  try {
    const body = (await req.json()) as {
      entity: "project" | "episode" | "character" | "location" | "prop" | "shot";
      data: Record<string, unknown>;
    };

    let savedItem: unknown = null;
    if (body.entity === "project") {
      savedItem = await upsertProject({
        ...existing,
        ...(body.data as Partial<Project>),
        id,
        updatedAt: new Date().toISOString(),
      });
    } else if (body.entity === "episode") {
      savedItem = await upsertEpisode({ ...(body.data as unknown as Episode), projectId: id });
    } else if (body.entity === "character") {
      savedItem = await upsertCharacter({
        ...(body.data as unknown as CharacterAsset),
        projectId: id,
      });
    } else if (body.entity === "location") {
      savedItem = await upsertLocation({
        ...(body.data as unknown as LocationAsset),
        projectId: id,
      });
    } else if (body.entity === "prop") {
      savedItem = await upsertProp({ ...(body.data as unknown as PropAsset), projectId: id });
    } else if (body.entity === "shot") {
      const incoming = body.data as unknown as Shot;
      savedItem = await upsertShot({ ...restoreShortenedPrompts(incoming, await getShot(incoming.id)), projectId: id });
    } else {
      return NextResponse.json(
        { error: "Unsupported entity type" },
        { status: 400 }
      );
    }

    if (returnEntityOnly) {
      return NextResponse.json({ ok: true, entity: body.entity, item: savedItem });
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
