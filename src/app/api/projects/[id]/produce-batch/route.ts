import { NextResponse } from "next/server";
import {
  getProject,
  getProjectBundle,
  listEpisodes,
  listShots,
  saveTimeline,
} from "@/lib/db";
import { produceShotAssets } from "@/lib/pipeline";
import { assembleEpisodeTimeline } from "@/lib/timeline-utils";

/**
 * Resumable Batch Production Queue:
 * Produces up to `limit` pending/storyboarded shots (skipping already-ready shots),
 * and auto-assembles any episode whose shots are all ready onto its NLE timeline.
 */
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
    const body = (await req.json().catch(() => ({}))) as {
      episodeId?: string;
      limit?: number;
      autoAssemble?: boolean;
      heroOnly?: boolean;
    };
    const limit = Math.max(1, Math.min(30, Number(body.limit) || 8));
    const allShots = await listShots(id, body.episodeId);
    const pending = allShots.filter((s) => {
      if (s.status === "ready") return false;
      if (body.heroOnly) {
        return s.actionPrompt.includes("[HERO MOTION]");
      }
      return true;
    });
    const batch = pending.slice(0, limit);

    let produced = 0;
    const touchedEpisodeIds = new Set<string>();

    for (const shot of batch) {
      const res = await produceShotAssets(id, shot.id);
      if (res.status === "ready") produced++;
      touchedEpisodeIds.add(shot.episodeId);
    }

    if (body.autoAssemble !== false) {
      const episodes = await listEpisodes(id);
      for (const epId of touchedEpisodeIds) {
        const epShots = await listShots(id, epId);
        if (epShots.length > 0 && epShots.every((s) => s.status === "ready")) {
          const assembled = assembleEpisodeTimeline(epId, epShots);
          await saveTimeline(id, assembled);
        }
      }
      // Also assemble if a single episodeId was requested and has ready shots
      if (body.episodeId && episodes.some((e) => e.id === body.episodeId)) {
        const epShots = await listShots(id, body.episodeId);
        if (epShots.some((s) => s.status === "ready")) {
          await saveTimeline(id, assembleEpisodeTimeline(body.episodeId, epShots));
        }
      }
    }

    const remaining = Math.max(0, pending.length - batch.length);
    return NextResponse.json({
      ok: true,
      produced,
      remaining,
      totalShots: allShots.length,
      bundle: await getProjectBundle(id),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Batch production failed" },
      { status: 500 }
    );
  }
}
