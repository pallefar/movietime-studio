import { NextResponse } from "next/server";
import { isCrossSite } from "@/lib/local-tools";
import { saveLayout } from "@/lib/world-store";

export const runtime = "nodejs";

const MAX_BYTES = 600 * 1024 * 1024;

/** Turns the frames filmed in the 3D set into the shot's layout and depth guide. */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  if (isCrossSite(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (Number(req.headers.get("content-length") || 0) > MAX_BYTES) return NextResponse.json({ error: "That is too much to save at once" }, { status: 413 });
  const { id } = await context.params;
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "The frames did not arrive" }, { status: 400 });
  const read = (name: string) => Promise.all(form.getAll(name).filter((f): f is File => f instanceof File).map(async (f) => Buffer.from(await f.arrayBuffer())));
  try {
    const [layout, depth, still, mix, effects] = await Promise.all(["layout", "depth", "still", "mix", "effects"].map(read));
    await saveLayout(id, String(form.get("film") || ""), Number(form.get("shot")), { layout, depth, still: still[0] ?? null, mix: mix[0] ?? null, effects: effects[0] ?? null });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "The layout could not be saved" }, { status: 400 });
  }
}
