import { NextResponse } from "next/server";
import { deleteShotReview, getShot, listScenes, saveShotReview, setSceneLayout } from "@/lib/db";
import { isCrossSite } from "@/lib/local-tools";
import { getProductionBoard, getTakeSignature, listLayoutFolders } from "@/lib/production-board";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(req: Request, context: Context) {
  const { id } = await context.params;
  const episodeId = new URL(req.url).searchParams.get("episodeId") || "";
  const board = await getProductionBoard(id, episodeId);
  if (!board) return NextResponse.json({ error: "Part not found" }, { status: 404 });
  return NextResponse.json(board);
}

export async function POST(req: Request, context: Context) {
  if (isCrossSite(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as {
    action?: "review" | "layout";
    shotId?: string;
    verdict?: "approved" | "retake" | null;
    note?: string;
    sceneId?: string;
    folder?: string | null;
  };

  if (body.action === "review" && body.shotId) {
    const shot = await getShot(body.shotId);
    if (!shot || shot.projectId !== id) return NextResponse.json({ error: "Shot not found" }, { status: 404 });
    if (!body.verdict) {
      await deleteShotReview(id, shot.id);
      return NextResponse.json({ ok: true });
    }
    if (body.verdict !== "approved" && body.verdict !== "retake") {
      return NextResponse.json({ error: "Unknown verdict" }, { status: 400 });
    }
    const takeSignature = getTakeSignature(id, shot);
    if (!takeSignature) {
      return NextResponse.json({ error: `Shot ${shot.shotNumber} has no take to review yet` }, { status: 409 });
    }
    await saveShotReview(id, {
      shotId: shot.id,
      verdict: body.verdict,
      note: String(body.note || "").trim().slice(0, 500),
      takeSignature,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "layout" && body.sceneId) {
    if (!(await listScenes(id)).some((s) => s.id === body.sceneId)) {
      return NextResponse.json({ error: "Scene not found" }, { status: 404 });
    }
    if (body.folder && !listLayoutFolders(id).includes(body.folder)) {
      return NextResponse.json({ error: "Layout folder not found" }, { status: 404 });
    }
    await setSceneLayout(id, body.sceneId, body.folder || null);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
