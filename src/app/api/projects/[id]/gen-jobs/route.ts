import { NextResponse } from "next/server";
import {
  abortProjectGenQueue,
  listLiveGenJobs,
  startCharacterAngleJob,
  startMissingAnglesQueueOnServer,
  startShotVideoJob,
} from "@/lib/gen-jobs";
import type { CharacterReferenceSheets } from "@/lib/types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const jobs = listLiveGenJobs(id);
  const running = jobs.filter(
    (j) => j.status === "running" || j.status === "queued"
  );
  return NextResponse.json({
    ok: true,
    runningCount: running.length,
    jobs,
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as {
    action?: "character_angle" | "missing_angles_queue" | "shot_video" | "abort_queue";
    characterId?: string;
    angle?: keyof CharacterReferenceSheets;
    shotId?: string;
    shotNumber?: number;
  };

  if (body.action === "abort_queue") {
    abortProjectGenQueue(id);
    return NextResponse.json({ ok: true, jobs: listLiveGenJobs(id) });
  }

  if (body.action === "missing_angles_queue") {
    startMissingAnglesQueueOnServer(id);
    return NextResponse.json({ ok: true, jobs: listLiveGenJobs(id) });
  }

  if (body.action === "character_angle" && body.characterId && body.angle) {
    const job = startCharacterAngleJob({
      projectId: id,
      characterId: body.characterId,
      angle: body.angle,
    });
    return NextResponse.json({ ok: true, job, jobs: listLiveGenJobs(id) });
  }

  if (body.action === "shot_video" && body.shotId) {
    const job = startShotVideoJob({
      projectId: id,
      shotId: body.shotId,
      shotNumber: body.shotNumber || 1,
    });
    return NextResponse.json({ ok: true, job, jobs: listLiveGenJobs(id) });
  }

  return NextResponse.json({ error: "Invalid gen-jobs action" }, { status: 400 });
}
