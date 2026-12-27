import { getProject } from "@/lib/db";
import { identifier } from "@/lib/director";
import { readCloudCatalog, type DirectorCatalog } from "@/lib/director-catalog";

type Context = { params: Promise<{ id: string }> };
const reply = (body: DirectorCatalog, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request, ctx: Context) {
  // Next can dispatch HEAD to GET. Only explicit reads should contact the cloud.
  if (req.method !== "GET")
    return reply({ ready: false, reason: "Use GET to read the catalog." }, 405);
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none")
    return reply(
      { ready: false, reason: "Open the catalog from Studio." },
      403,
    );
  const { id } = await ctx.params;
  if (!identifier.safeParse(id).success || !(await getProject(id)))
    return reply({ ready: false, reason: "Project not found." }, 404);
  return reply(await readCloudCatalog());
}
