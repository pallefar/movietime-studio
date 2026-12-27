import { z } from "zod";
import { directorShot, identifier } from "@/lib/director";
import { buildWorld, directorDB } from "@/lib/director-server";
import { getProject } from "@/lib/db";
type Context = { params: Promise<{ id: string }> };
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
const world = directorShot.pick({
  set: true,
  prop: true,
  actors: true,
  seed: true,
});
const save = z.object({
  episode: identifier,
  changes: z
    .array(z.object({ revision: z.number().int().min(0), shot: directorShot }))
    .min(1)
    .max(500),
});

export async function GET(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const episode = new URL(req.url).searchParams.get("episode");
  if (
    !identifier.safeParse(id).success ||
    !identifier.safeParse(episode).success
  )
    return fail("Invalid selection.");
  const db = await directorDB();
  const args = [id, episode];
  const revisions = await db.query(
    `SELECT revision,shot FROM (
 SELECT r.*, row_number() over(partition by shot_id order by revision desc) AS rank
 FROM director_revisions r JOIN shots s ON r.shot_id=s.id WHERE s.project_id=$1 AND s.episode_id=$2
 ) recent WHERE rank<=10 ORDER BY revision DESC`,
    args,
  );
  const takes = await db.query(
    "SELECT take FROM director_takes WHERE project_id=$1 AND episode_id=$2 ORDER BY created DESC LIMIT 200",
    args,
  );
  const job = await db.query(
    "SELECT status FROM director_jobs WHERE project_id=$1 AND episode_id=$2 AND status->>'state'='Building' AND created>now()-interval '2 hours' ORDER BY created DESC LIMIT 1",
    args,
  );
  return Response.json({
    revisions: revisions.rows,
    takes: takes.rows.map((r) => r.take),
    job: job.rows[0]?.status,
  });
}
export async function POST(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  if (!identifier.safeParse(id).success || !(await getProject(id)))
    return fail("Missing project.", 404);
  const body = await req.json().catch(() => null);
  if (body?.world) {
    const w = world.safeParse(body.world);
    if (!w.success) return fail("Invalid world.");
    try {
      return Response.json({ objects: await buildWorld(w.data) });
    } catch {
      return fail(
        "Build the C++ renderer with npm run build:world on the host.",
        503,
      );
    }
  }
  const parsed = save.safeParse(body);
  if (!parsed.success)
    return fail(
      "Invalid scene revision. Check shot durations, scales and cameras.",
    );
  const { changes, episode } = parsed.data;
  for (const { shot } of changes) {
    const review = shot.review;
    if (!review) continue;
    if (![review.image, review.still].every(
      (file) => !file || file.startsWith(`projects/${id}/`),
    )) return fail("Use review images from this project.");
    if (!shot.prompt.trim() || shot.prompt.length > 2000)
      return fail("Review prompts must contain 1 to 2,000 characters.");
    if (review.approvedPrompt && review.approvedPrompt !== shot.prompt.trim())
      return fail("The prompt has changed since review.", 409);
  }
  const db = await directorDB();
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    for (const { revision, shot } of changes.sort((a, b) =>
      a.shot.id.localeCompare(b.shot.id),
    )) {
      const result = await c.query(
        `INSERT INTO director_revisions(shot_id,revision,shot)
    SELECT id,$4::integer+1,$5::jsonb FROM shots WHERE id=$1 AND project_id=$2 AND episode_id=$3
    AND $4::integer=(SELECT COALESCE(max(revision),0) FROM director_revisions WHERE shot_id=$1)
    ON CONFLICT DO NOTHING`,
        [shot.id, id, episode, revision, shot],
      );
      if (!result.rowCount) {
        await c.query("ROLLBACK");
        return fail(
          "Shot missing or edited elsewhere. Export your plan before refreshing.",
          409,
        );
      }
    }
    await c.query("COMMIT");
    return Response.json({ ok: true });
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
