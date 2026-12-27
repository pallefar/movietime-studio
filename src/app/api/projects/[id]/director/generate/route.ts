import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getProject, getSettings, getShot } from "@/lib/db";
import { identifier, promptReady } from "@/lib/director";
import { adultCastOnly } from "@/lib/director-deepseek";
import { savedDirection, recordTake } from "@/lib/director-server";
import { companionStatuses } from "@/lib/director-companion";
import {
  generateTake,
  submission,
  TakeError,
  videoStatus,
} from "@/lib/director-generate";

type Context = { params: Promise<{ id: string }> };
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });
const pending = new Set<string>();

export async function GET(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  if (!identifier.safeParse(id).success || !(await getProject(id)))
    return fail("Project not found.", 404);
  const result =
    new URL(req.url).searchParams.get("companion") === "1"
      ? { workers: await companionStatuses() }
      : videoStatus(await getSettings());
  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin")
    return fail("Use the Studio window to approve a take.", 403);
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return fail("Submit the approved frame as JSON.", 415);
  }
  if (Number(req.headers.get("content-length")) > 6_050_000)
    return fail("Frame too large.", 413);
  const input = submission.safeParse(await req.json().catch(() => null));
  if (!identifier.safeParse(id).success || !input.success) {
    return fail("Confirm a provider, prompt, shot and camera frame or C++ guide.");
  }
  const [project, shot] = await Promise.all([
    getProject(id),
    getShot(input.data.shotId),
  ]);
  if (
    !project ||
    !shot ||
    shot.projectId !== id ||
    !identifier.safeParse(shot.episodeId).success
  ) {
    return fail("Shot not found in this project.", 404);
  }
  const direction = await savedDirection(shot.id);
  if (direction && !promptReady(direction, input.data.prompt))
    return fail("Review and approve this exact prompt in 3D Studio before generating.", 409);
  if (!input.data.adult && direction?.adult)
    return fail(
      "This shot is marked 18+. Review the saved scene and confirm the cast.",
      409,
    );
  if (input.data.adult && !adultCastOnly(input.data.prompt))
    return fail("Only adult characters can appear in an 18+ scene.");
  if (pending.has(shot.id))
    return fail("A take is already running for this shot.", 409);
  pending.add(shot.id);
  try {
    const result = await generateTake(
      project,
      shot,
      await getSettings(),
      input.data,
      direction?.review,
    );
    const take = {
      id: randomUUID(),
      shotId: shot.id,
      label: result.model,
      video: result.video,
      duration: result.durationSec,
      created: new Date().toISOString(),
    };
    // Keep an already billed result accessible even if history persistence fails.
    const warning = await recordTake(id, shot.episodeId, take).then(
      () => undefined,
      () => "Take saved on disk but could not be added to history.",
    );
    return NextResponse.json({ ...result, take, warning }, { status: 201 });
  } catch (error) {
    if (error instanceof TakeError) return fail(error.message, error.status);
    // Provider errors can contain credentials and private media links.
    return fail(
      "Could not verify the take. Check provider job history before retrying to avoid another charge.",
      502,
    );
  } finally {
    pending.delete(shot.id);
  }
}
