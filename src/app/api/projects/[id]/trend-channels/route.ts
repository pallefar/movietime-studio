import path from "node:path";
import { NextResponse } from "next/server";
import { ChannelFileError, traits } from "@/lib/channel-stats";
import { addChannel, addExport, deleteChannel, listChannels, refreshChannel, youtubeReady } from "@/lib/channel-study";
import { getSettings, saveSettings } from "@/lib/db";
import { isCrossSite } from "@/lib/local-tools";
import { TrendRequestError } from "@/lib/trend-lab-runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const MAX_EXPORT = 10 * 1024 * 1024;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(_req: Request, context: Context) {
  const { id } = await context.params;
  const channels = listChannels(id);
  const all = channels.flatMap((c) => c.rated);
  return NextResponse.json({
    youtube: await youtubeReady(),
    channels: channels.map((c) => ({ ...c, rated: c.rated.slice(0, 12), compared: c.rated.length, traits: traits(c.rated) })),
    // Every video is compared with its own channel first, so channels of any size can be put together.
    together: channels.filter((c) => c.rated.length > 0).length > 1 ? { compared: all.length, traits: traits(all) } : null,
  });
}

/** Exports come as UTF-8 or, from some tools, UTF-16. */
const decode = (data: Buffer) => (data[0] === 0xff && data[1] === 0xfe ? data.toString("utf16le") : data.toString("utf-8"));

export async function POST(req: Request, context: Context) {
  if (isCrossSite(req)) return refuse("Not allowed", 403);
  const { id } = await context.params;
  if (!/^[\w-]+$/.test(id)) return refuse("Project not found", 404);
  try {
    if (req.headers.get("content-type")?.includes("multipart/form-data")) {
      if (Number(req.headers.get("content-length") || 0) > MAX_EXPORT) return refuse("That file is over 10 MB", 413);
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) return refuse("Add the exported file");
      if (!/^\.(csv|tsv|txt)$/i.test(path.extname(file.name))) return refuse("Add a CSV file. If you got a ZIP, open it first.");
      const name = text(form.get("name"), 80) || path.basename(file.name, path.extname(file.name)).slice(0, 80);
      return NextResponse.json({ channel: await addExport(id, name, decode(Buffer.from(await file.arrayBuffer())), text(form.get("engine"), 20) || null) });
    }
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const channel = text(body.channel, 60);
    const engine = text(body.engine, 20) || null;
    if (body.action === "add") return NextResponse.json({ channel: await addChannel(id, text(body.address, 300), engine) });
    if (body.action === "refresh") await refreshChannel(id, channel, engine);
    else if (body.action === "delete") deleteChannel(id, channel);
    else if (body.action === "key") {
      const key = text(body.key, 200);
      if (!/^[\w-]{20,}$/.test(key)) return refuse("That doesn't look like a Google API key");
      await saveSettings({ ...(await getSettings()), youtube: { apiKey: key } });
    } else return refuse("Unsupported action");
    return NextResponse.json({ ok: true });
  } catch (err) {
    const known = err instanceof TrendRequestError || err instanceof ChannelFileError;
    return refuse(err instanceof Error ? err.message : "Something went wrong", known ? 409 : 400);
  }
}
