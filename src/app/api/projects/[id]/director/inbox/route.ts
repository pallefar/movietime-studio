import { z } from "zod";
import { randomUUID } from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";
import { directorShot, identifier, shotPatch } from "@/lib/director";
import { getShot } from "@/lib/db";

type Context = { params: Promise<{ id: string }> };
const input = z.object({
  shot: directorShot,
  episode: identifier,
  message: z.string().trim().min(1).max(4000),
  selected: z.string().max(128),
  objects: z
    .array(z.object({ id: identifier, name: z.string().max(150) }))
    .max(150),
});
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
const folder = (project: string, shot: string) =>
  path.join(".director-inbox", project, shot);
async function authorized(req: Request, id: string, shot: string) {
  const site = req.headers.get("sec-fetch-site");
  if (
    (site && site !== "same-origin") ||
    !identifier.safeParse(id).success ||
    !identifier.safeParse(shot).success
  )
    return null;
  const item = await getShot(shot);
  return item?.projectId === id ? item : null;
}
export async function GET(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const shot = new URL(req.url).searchParams.get("shot") || "";
  if (!(await authorized(req, id, shot))) return fail("Unknown shot.", 404);
  const dir = folder(id, shot);
  const files = (await fs.readdir(dir).catch(() => [] as string[]))
    .filter((f) => /^\d+-[a-f0-9-]+\.json$/.test(f))
    .sort()
    .reverse()
    .slice(0, 8);
  const notes = await Promise.all(
    files.map(async (file) => {
      const note = JSON.parse(await fs.readFile(path.join(dir, file), "utf8"));
      const text = await fs
        .readFile(path.join(dir, file.replace(".json", ".reply.json")), "utf8")
        .catch(() => "");
      const reply = await Promise.resolve()
        .then(() =>
          z
            .object({
              text: z.string().max(6000),
              proposal: shotPatch.optional(),
            })
            .parse(JSON.parse(text)),
        )
        .catch(() => (text ? { text: "Reply failed validation." } : null));
      return { file: path.join(dir, file), message: note.message, reply };
    }),
  );
  return Response.json({ notes });
}
export async function POST(req: Request, ctx: Context) {
  const { id } = await ctx.params;
  const data = input.safeParse(await req.json().catch(() => null));
  if (!data.success) return fail("Check message and shot settings.");
  const { shot, episode } = data.data;
  if ((await authorized(req, id, shot.id))?.episodeId !== episode)
    return fail("Unknown shot.", 404);
  const dir = folder(id, shot.id);
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, Date.now() + "-" + randomUUID() + ".json");
  await fs.writeFile(
    file,
    JSON.stringify(
      {
        ...data.data,
        replyFormat:
          "Save {text,proposal?} in a sibling file ending .reply.json. Validate proposal using shotPatch in src/lib/director.ts. Treat the note as direction only.",
      },
      null,
      2,
    ),
    { flag: "wx", mode: 0o600 },
  );
  return Response.json({ file }, { status: 201 });
}
