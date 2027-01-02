import path from "node:path";
import { NextResponse } from "next/server";
import { isCrossSite } from "@/lib/local-tools";
import { checkLink, deleteRecipe, listRecipes } from "@/lib/trend-lab";
import { SCORE_PARTS, totalScore, type Purpose } from "@/lib/trend-lab-score";
import { timesOf } from "@/lib/channel-study";
import { listTemplates, openTemplate, saveTemplate } from "@/lib/trend-templates";
import { getReaders } from "@/lib/trend-lab-reader";
import { TrendRequestError, addRecipe, currentRecipe, lookAgain, makeOurs, measureOurs, scoreOurs } from "@/lib/trend-lab-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const MAX_BYTES = 300 * 1024 * 1024;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const purposeOf = (v: unknown): Purpose => (v === "ad" ? "ad" : "views");
const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(_req: Request, context: Context) {
  const { id } = await context.params;
  // The names of the parts and the total go along, so the Movie Studio Mac app shows the same score as this page.
  const recipes = listRecipes(id).map((r) => ({ ...currentRecipe(id, r), total: r.review ? totalScore(r.review.parts) : null }));
  return NextResponse.json({ recipes, templates: listTemplates(id).map((t) => ({ ...currentRecipe(id, t), about: t.about, starter: t.starter })), readers: await getReaders(), parts: SCORE_PARTS.map(({ id, label }) => ({ id, label })) });
}

/** A form adds a video as a file or a YouTube link. */
async function add(req: Request, projectId: string) {
  if (Number(req.headers.get("content-length") || 0) > MAX_BYTES) return refuse("That file is over 300 MB", 413);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const rawLink = text(form?.get("link"), 500);
  const engine = text(form?.get("engine"), 20) || null;
  const purpose = purposeOf(form?.get("purpose"));
  const link = rawLink ? checkLink(rawLink) : null;
  if (link?.kind === "invalid") return refuse("That doesn't look like a link to a video");

  if (file instanceof File && file.size > 0) {
    const ext = path.extname(file.name).toLowerCase();
    if (![".mp4", ".mov", ".webm"].includes(ext)) return refuse("Add an MP4, MOV or WEBM file");
    const label = path.basename(file.name, path.extname(file.name)).slice(0, 80) || "Video";
    const data = Buffer.from(await file.arrayBuffer());
    return NextResponse.json({ recipe: await addRecipe(projectId, { label, url: rawLink || null, result: link?.kind === "youtube" ? timesOf(projectId, link.url) : undefined, video: { ext, data } }, engine, purpose) });
  }
  if (!link) return refuse("Add a video file or a YouTube link");
  if (link.kind === "other") return refuse(`${link.site} videos can't be opened from a link. Save the video, then add the file here and keep the link with it.`);
  return NextResponse.json({ recipe: await addRecipe(projectId, { label: link.url, url: link.url, result: timesOf(projectId, link.url) }, engine, purpose) });
}

interface Body {
  action?: "look" | "score" | "make" | "measure" | "score_ours" | "save_template" | "delete";
  recipe?: string;
  version?: string;
  engine?: string;
  purpose?: string;
  title?: string;
  idea?: string;
}

export async function POST(req: Request, context: Context) {
  if (isCrossSite(req)) return refuse("Not allowed", 403);
  const { id } = await context.params;
  if (!/^[\w-]+$/.test(id)) return refuse("Project not found", 404);
  try {
    if (req.headers.get("content-type")?.includes("multipart/form-data")) return await add(req, id);
    const body = (await req.json().catch(() => ({}))) as Body;
    const recipe = text(body.recipe, 60);
    const engine = text(body.engine, 20) || null;
    const purpose = purposeOf(body.purpose);
    if (body.action === "score_ours") {
      return NextResponse.json({ recipe: await scoreOurs(id, recipe, text(body.version, 60), engine, purpose) });
    }
    if (body.action === "save_template") return NextResponse.json({ template: saveTemplate(id, recipe, text(body.title, 120)) });
    if (body.action === "make") openTemplate(id, recipe);
    if (body.action === "look" || body.action === "score") await lookAgain(id, recipe, engine, purpose, body.action === "score");
    else if (body.action === "make") await makeOurs(id, recipe, { title: text(body.title, 120), idea: text(body.idea, 2000), engine });
    else if (body.action === "measure") await measureOurs(id, recipe, text(body.version, 60));
    else if (body.action === "delete") deleteRecipe(id, recipe);
    else return refuse("Unsupported action");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return refuse(err instanceof Error ? err.message : "Something went wrong", err instanceof TrendRequestError ? 409 : 400);
  }
}
