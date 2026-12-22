import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import {
  getProject,
  getProjectBundle,
  listShots,
  saveTimeline,
  upsertProject,
} from "@/lib/db";
import { resolveMediaPath } from "@/lib/paths";
import {
  assembleEpisodeTimeline,
  createEmptyTimeline,
  getTimelineDuration,
} from "@/lib/timeline-utils";
import type { TimelineClip, TimelineState } from "@/lib/types";

function probeVideoDurationSec(absPath: string): number {
  try {
    if (!fs.existsSync(absPath)) return 20;
    const out = execFileSync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", absPath],
      { timeout: 10_000, encoding: "utf-8" }
    ).trim();
    const parsed = Number.parseFloat(out);
    if (Number.isFinite(parsed) && parsed > 0.2) {
      return Math.round(parsed * 100) / 100;
    }
  } catch {
    // fallback if ffprobe unavailable
  }
  return 20;
}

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
      action: "auto_assemble" | "save" | "import_video";
      episodeId: string;
      state?: TimelineState;
      videoPath?: string;
      clipName?: string;
    };

    let importedClipId: string | undefined;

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
    } else if (body.action === "import_video" && body.videoPath) {
      const bundle = await getProjectBundle(id);
      const epId = body.episodeId || bundle?.episodes[0]?.id;
      if (!epId) {
        return NextResponse.json({ error: "No episode available to import into" }, { status: 400 });
      }
      const absPath = resolveMediaPath(body.videoPath);
      if (!fs.existsSync(absPath)) {
        return NextResponse.json({ error: `Video file not found: ${body.videoPath}` }, { status: 404 });
      }
      const durationSec = probeVideoDurationSec(absPath);
      const existing = bundle?.timelines[epId] || createEmptyTimeline(epId);
      const targetTrack =
        existing.tracks.find((t) => t.role === "main_video") ||
        existing.tracks.find((t) => t.type === "video") ||
        existing.tracks[0];
      const startSec = existing.clips.length > 0 ? getTimelineDuration(existing) : 0;
      importedClipId = uuidv4();
      const newClip: TimelineClip = {
        id: importedClipId,
        trackId: targetTrack.id,
        type: "video",
        name: body.clipName || body.videoPath.split("/").pop() || "Showdown Master",
        mediaPath: body.videoPath,
        startSec,
        durationSec,
        trimInSec: 0,
        trimOutSec: durationSec,
        sourceDurationSec: durationSec,
        volume: 1,
        opacity: 1,
        fadeInSec: 0,
        fadeOutSec: 0,
        speed: 1,
        color: "#C84B31",
      };
      await saveTimeline(id, {
        ...existing,
        clips: [...existing.clips, newClip],
      });
    } else {
      return NextResponse.json(
        { error: "Invalid timeline action" },
        { status: 400 }
      );
    }

    const updatedBundle = await getProjectBundle(id);
    return NextResponse.json({
      ...(updatedBundle || {}),
      importedClipId,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Timeline operation failed" },
      { status: 500 }
    );
  }
}
