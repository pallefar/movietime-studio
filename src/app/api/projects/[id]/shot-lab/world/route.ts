import { NextResponse } from "next/server";
import { isCrossSite } from "@/lib/local-tools";
import { getFilmView } from "@/lib/shot-lab";
import { readWorld, saveModel, saveWorld } from "@/lib/world-store";
import { checkShot, stagingOf } from "@/lib/world/camera";
import type { World } from "@/lib/world/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const MAX_MODEL = 200 * 1024 * 1024;

const failed = (err: unknown) => NextResponse.json({ error: err instanceof Error ? err.message : "Something went wrong" }, { status: 400 });

function describe(id: string, slug: string, world: World | null) {
  const film = getFilmView(id, slug)!;
  const shots = film.shots.map((s) => ({ n: s.n, title: s.title, seconds: s.seconds, scene: s.scene, action: s.action }));
  const problems = world
    ? Object.fromEntries(shots.filter((s) => world.shots[s.n]).map((s) => [s.n, checkShot(world, stagingOf(world, s.n), s.seconds, film.width / film.height, world.shots[s.n - 1] ?? null)]))
    : {};
  return { world, problems, film: { title: film.title, width: film.width, height: film.height, look: film.look, shots, lines: film.lines } };
}

export async function GET(req: Request, context: Context) {
  const { id } = await context.params;
  const slug = new URL(req.url).searchParams.get("film") || "";
  if (!getFilmView(id, slug)) return NextResponse.json({ error: "Film not found" }, { status: 404 });
  try {
    return NextResponse.json(describe(id, slug, readWorld(id, slug)));
  } catch (err) {
    return failed(err);
  }
}

/** Saves the whole set, and answers with what would spoil each shot. */
export async function PUT(req: Request, context: Context) {
  if (isCrossSite(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as { film?: string; world?: unknown };
  const slug = String(body.film || "");
  if (!getFilmView(id, slug)) return NextResponse.json({ error: "Film not found" }, { status: 404 });
  try {
    return NextResponse.json(describe(id, slug, saveWorld(id, slug, body.world)));
  } catch (err) {
    return failed(err);
  }
}

/** Adds a 3D model to the film. */
export async function POST(req: Request, context: Context) {
  if (isCrossSite(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (Number(req.headers.get("content-length") || 0) > MAX_MODEL) return NextResponse.json({ error: "That model is over 200 MB" }, { status: 413 });
  const { id } = await context.params;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file" }, { status: 400 });
  try {
    return NextResponse.json({ file: saveModel(id, String(form?.get("film") || ""), file.name, Buffer.from(await file.arrayBuffer())) });
  } catch (err) {
    return failed(err);
  }
}
