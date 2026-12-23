import { NextResponse } from "next/server";
import { resolveMediaPath } from "@/lib/paths";
import { getFilmView } from "@/lib/shot-lab";
import { stillStrip } from "@/lib/shot-lab-stills";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A strip of stills from a clip (10) or a 3D layout (first, middle and last, or only the first). */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const query = new URL(req.url).searchParams;
  const shot = getFilmView(id, query.get("film") || "")?.shots.find((s) => s.n === Number(query.get("shot")));
  const file = query.get("file");
  const video = file ? shot?.takes.find((t) => t.kind === "clip" && t.file === file)?.path : shot?.layout;
  if (!video || !/\.mp4$/i.test(video)) return NextResponse.json({ error: "Video not found" }, { status: 404 });
  try {
    const strip = await stillStrip(resolveMediaPath(video), file ? 10 : query.has("first") ? 1 : 3);
    return new Response(new Uint8Array(strip), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" } });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "No stills" }, { status: 500 });
  }
}
