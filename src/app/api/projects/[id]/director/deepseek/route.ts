import { getProject, getShot } from "@/lib/db";
import { isAdultShot } from "@/lib/director-server";
import { identifier } from "@/lib/director";
import {
  adultCastOnly,
  deepSeekStatus,
  directionsRequest,
  planDirections,
} from "@/lib/director-deepseek";

type Context = { params: Promise<{ id: string }> };
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const pending = new Set<string>();

export async function GET(_req: Request, ctx: Context) {
  const { id } = await ctx.params;
  if (!identifier.safeParse(id).success || !(await getProject(id)))
    return reply({ error: "Project not found." }, 404);
  return reply(deepSeekStatus());
}

export async function POST(req: Request, ctx: Context) {
  const site = req.headers.get("sec-fetch-site");
  const origin = req.headers.get("origin");
  if (
    (site && site !== "same-origin") ||
    (origin &&
      origin !== "https://" + req.headers.get("host") &&
      origin !== "http://" + req.headers.get("host"))
  )
    return reply({ error: "Approve prompt planning from Studio." }, 403);
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply({ error: "Submit a JSON prompt." }, 415);
  if (Number(req.headers.get("content-length")) > 16500)
    return reply({ error: "Reduce the prompt to 2000 characters." }, 413);
  const { id } = await ctx.params;
  const input = directionsRequest.safeParse(await req.json().catch(() => null));
  if (!identifier.safeParse(id).success || !input.success)
    return reply(
      { error: "Confirm a shot and prompt of up to 2000 characters." },
      400,
    );
  const { episode, shotId, prompt } = input.data;
  if (!adultCastOnly(prompt))
    return reply(
      { error: "This workflow accepts only adult characters." },
      400,
    );
  const shot = await getShot(shotId);
  if (!shot || shot.projectId !== id || shot.episodeId !== episode)
    return reply({ error: "Shot not found in this episode." }, 404);
  if (!input.data.adult && (await isAdultShot(shot.id)))
    return reply(
      { error: "Review the saved 18+ scene and confirm the cast." },
      409,
    );
  const status = deepSeekStatus();
  if (!status.ready) return reply({ error: status.reason }, 409);
  if (pending.has(shotId))
    return reply(
      { error: "This shot already has a direction request in progress." },
      409,
    );
  pending.add(shotId);
  try {
    return reply(await planDirections(input.data));
  } catch {
    // Do not expose upstream messages, user text, or credentials.
    return reply(
      {
        error:
          "DeepSeek did not return a usable shot direction. Check the model, access and provider history before retrying.",
      },
      502,
    );
  } finally {
    pending.delete(shotId);
  }
}
