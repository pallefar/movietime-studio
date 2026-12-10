import { NextResponse } from "next/server";
import {
  getProject,
  getProjectBundle,
  listShots,
  saveTimeline,
  upsertProject,
} from "@/lib/db";
import { assembleEpisodeTimeline } from "@/lib/timeline-utils";
import type { TimelineState } from "@/lib/types";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  try {
    const body = (await req.json()) as {
      action: "auto_assemble" | "save";
      episodeId: string;
      state?: TimelineState;
    };

    if (body.action === "auto_assemble") {
      const shots = await listShots(id, body.episodeId);
      const assembled = assembleEpisodeTimeline(body.episodeId, shots);
      await saveTimeline(id, assembled);
      await upsertProject({
        ...project,
        stage: "timeline",
        updatedAt: new Date().toISOString(),
      });
    } else if (body.action === "save" && body.state) {
      await saveTimeline(id, body.state);
    } else {
      return NextResponse.json(
        { error: "Invalid timeline action" },
        { status: 400 }
      );
    }

    return NextResponse.json(await getProjectBundle(id));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Timeline operation failed" },
      { status: 500 }
    );
  }
}
