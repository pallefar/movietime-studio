import path from "node:path";
import { NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import {
  getProject,
  getProjectBundle,
  getTimeline,
  upsertExport,
} from "@/lib/db";
import { renderTimelineToMp4 } from "@/lib/ffmpeg";
import { getProjectSubdir, toRelativeMediaPath } from "@/lib/paths";
import type { AspectRatio, ExportJob } from "@/lib/types";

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
      episodeId: string;
      resolution?: "720p" | "1080p" | "4k";
      aspectRatioOverride?: AspectRatio;
      burnSubtitles?: boolean;
    };

    const timeline = await getTimeline(body.episodeId);
    if (!timeline) {
      return NextResponse.json(
        {
          error:
            "No timeline found for this episode. Auto-assemble the timeline first.",
        },
        { status: 400 }
      );
    }

    const exportId = uuidv4();
    const exportsDir = getProjectSubdir(id, "exports");
    const baseName = `episode_${body.episodeId.slice(0, 8)}_${exportId.slice(0, 6)}`;
    const outputAbsPath = path.join(exportsDir, `${baseName}.mp4`);
    const srtAbsPath = path.join(exportsDir, `${baseName}.srt`);
    const vttAbsPath = path.join(exportsDir, `${baseName}.vtt`);

    const job: ExportJob = {
      id: exportId,
      episodeId: body.episodeId,
      projectId: id,
      resolution: body.resolution || "1080p",
      burnSubtitles: Boolean(body.burnSubtitles),
      status: "rendering",
      progress: 5,
      createdAt: new Date().toISOString(),
    };
    await upsertExport(job);

    try {
      await renderTimelineToMp4({
        timeline,
        aspectRatio: body.aspectRatioOverride || project.aspectRatio,
        resolution: job.resolution,
        outputAbsPath,
        srtAbsPath,
        vttAbsPath,
        burnSubtitles: job.burnSubtitles,
        onProgress: (pct) => {
          void upsertExport({ ...job, progress: pct });
        },
      });

      const completed = await upsertExport({
        ...job,
        status: "completed",
        progress: 100,
        outputPath: toRelativeMediaPath(outputAbsPath),
        srtPath: toRelativeMediaPath(srtAbsPath),
        vttPath: toRelativeMediaPath(vttAbsPath),
      });

      return NextResponse.json({
        exportJob: completed,
        bundle: await getProjectBundle(id),
      });
    } catch (renderErr) {
      const msg =
        renderErr instanceof Error ? renderErr.message : String(renderErr);
      await upsertExport({
        ...job,
        status: "failed",
        error: msg,
      });
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Export failed" },
      { status: 500 }
    );
  }
}
