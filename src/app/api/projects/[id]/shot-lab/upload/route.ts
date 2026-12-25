import { NextResponse } from "next/server";
import { isCrossSite } from "@/lib/local-tools";
import { getFilmView, saveUpload, updateFilm } from "@/lib/shot-lab";

export const runtime = "nodejs";

const SLOTS = ["layout", "depth", "frame", "clip", "sheet", "music"] as const;
const MAX_BYTES = 300 * 1024 * 1024;

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  if (isCrossSite(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (Number(req.headers.get("content-length") || 0) > MAX_BYTES) {
    return NextResponse.json({ error: "That file is over 300 MB" }, { status: 413 });
  }
  const { id } = await context.params;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const slot = SLOTS.find((s) => s === form?.get("slot"));
  const slug = String(form?.get("film") || "");
  const film = getFilmView(id, slug);
  if (!film) return NextResponse.json({ error: "Film not found" }, { status: 404 });
  if (!(file instanceof File) || !slot) return NextResponse.json({ error: "Choose a file" }, { status: 400 });
  const shot = Number(form?.get("shot") || 0);
  if (slot !== "sheet" && slot !== "music" && !film.shots.some((s) => s.n === shot)) {
    return NextResponse.json({ error: "Shot not found" }, { status: 404 });
  }
  try {
    const saved = saveUpload(id, slug, { slot, shot }, file.name, Buffer.from(await file.arrayBuffer()));
    if (slot === "layout" || slot === "depth") {
      // The camera words and the sharp still belong to the layout that was just replaced.
      updateFilm(id, slug, (f) => {
        const s = f.shots.find((x) => x.n === shot);
        delete s?.fromWorld;
        delete s?.camera;
      });
    }
    return NextResponse.json({ file: saved });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "The file could not be saved" }, { status: 400 });
  }
}
