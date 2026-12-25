import { NextResponse } from "next/server";
import { isCrossSite } from "@/lib/local-tools";
import { lineSound } from "@/lib/shot-lab-runner";

export const runtime = "nodejs";

/** Speaks one of the film's saved lines, so the 3D set can play it. */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  if (isCrossSite(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as { film?: string; line?: string };
  try {
    const sound = await lineSound(id, String(body.film || ""), String(body.line || ""));
    return new NextResponse(new Uint8Array(sound), { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "The line could not be spoken" }, { status: 400 });
  }
}
