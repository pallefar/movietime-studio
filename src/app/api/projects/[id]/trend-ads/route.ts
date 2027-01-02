import path from "node:path";
import { NextResponse } from "next/server";
import { isCrossSite } from "@/lib/local-tools";
import { deleteAd, listAds, makeAd, scoreAd } from "@/lib/trend-ads";
import { TrendRequestError } from "@/lib/trend-lab-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(_req: Request, context: Context) {
  const { id } = await context.params;
  return NextResponse.json({ ads: listAds(id) });
}

/** A form makes a new ad from a brief. JSON scores a finished version or removes an ad. */
export async function POST(req: Request, context: Context) {
  if (isCrossSite(req)) return refuse("Not allowed", 403);
  const { id } = await context.params;
  if (!/^[\w-]+$/.test(id)) return refuse("Project not found", 404);
  try {
    if (!req.headers.get("content-type")?.includes("multipart/form-data")) {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const ad = text(body.ad, 60);
      if (body.action === "score") return NextResponse.json({ recipe: await scoreAd(id, ad, text(body.file, 80), text(body.engine, 20) || null) });
      if (body.action !== "delete") return refuse("Unsupported action");
      deleteAd(id, ad);
      return NextResponse.json({ ok: true });
    }
    if (Number(req.headers.get("content-length") || 0) > MAX_PHOTOS * MAX_PHOTO_BYTES + 100_000) return refuse("Use photos under 20 MB", 413);
    const form = await req.formData();
    const field = (name: string, max: number) => text(form.get(name), max);
    const files = form.getAll("photo").filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length > MAX_PHOTOS) return refuse(`Add up to ${MAX_PHOTOS} product photos`);
    if (files.some((f) => f.size > MAX_PHOTO_BYTES)) return refuse("Use photos under 20 MB", 413);
    if (files.some((f) => !/^\.(png|jpe?g|webp)$/i.test(path.extname(f.name)))) return refuse("Add product photos as PNG, JPG or WEBP");
    const photos = await Promise.all(files.map(async (f) => ({ name: path.basename(f.name), data: Buffer.from(await f.arrayBuffer()) })));
    const ad = await makeAd(id, {
      title: field("title", 120),
      format: field("format", 40),
      brief: { product: field("product", 600), audience: field("audience", 300), claim: field("claim", 300), offer: field("offer", 80), link: field("link", 80) },
      recipe: field("recipe", 60) || null,
      vertical: field("shape", 10) !== "wide",
      label: field("label", 5) !== "no",
      engine: field("engine", 20) || null,
      photos,
    });
    return NextResponse.json({ ad });
  } catch (err) {
    return refuse(err instanceof Error ? err.message : "Something went wrong", err instanceof TrendRequestError ? 409 : 400);
  }
}
