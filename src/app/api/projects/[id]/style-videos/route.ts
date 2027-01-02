import { NextResponse } from "next/server";
import { findTool, isCrossSite } from "@/lib/local-tools";
import { addVideo, approveVideo, changeVideo, deleteVideo, listVideos, retryVideo, scoreVideo, stopVideo } from "@/lib/style-videos";
import { TrendRequestError } from "@/lib/trend-lab-runner";
import { StyleRequestError, installPack, packViews } from "@/lib/video-styles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(_req: Request, context: Context) {
  const { id } = await context.params;
  return NextResponse.json({ packs: packViews(), videos: listVideos(id), claude: Boolean(findTool("claude")) });
}

export async function POST(req: Request, context: Context) {
  if (isCrossSite(req)) return refuse("Not allowed", 403);
  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const video = text(body.video, 60);
  try {
    switch (body.action) {
      case "install":
        installPack(text(body.pack, 30));
        break;
      case "add":
        return NextResponse.json({
          video: addVideo(id, {
            pack: text(body.pack, 30),
            style: text(body.style, 60),
            title: text(body.title, 120),
            topic: text(body.topic, 6000),
            ratio: text(body.ratio, 5),
            seconds: Number(body.seconds),
            language: text(body.language, 40),
          }),
        });
      case "approve":
        return NextResponse.json({ film: await approveVideo(id, video) });
      case "change":
        changeVideo(id, video, text(body.note, 2000));
        break;
      case "retry":
        retryVideo(id, video);
        break;
      case "stop":
        stopVideo(id, video);
        break;
      case "delete":
        deleteVideo(id, video);
        break;
      case "score":
        return NextResponse.json({ recipe: await scoreVideo(id, video, text(body.engine, 20) || null) });
      default:
        return refuse("Unsupported action");
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const known = err instanceof StyleRequestError || err instanceof TrendRequestError;
    return refuse(err instanceof Error ? err.message : "Something went wrong", known ? 409 : 400);
  }
}
