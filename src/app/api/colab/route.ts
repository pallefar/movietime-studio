import { NextResponse } from "next/server";
import { getColabStatus, stopColabRuntime } from "@/lib/colab";
import { isCrossSite } from "@/lib/local-tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  return NextResponse.json(await getColabStatus(fresh));
}

export async function POST(req: Request) {
  if (isCrossSite(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { action?: string; endpoint?: string };
  if (body.action !== "stop" || !body.endpoint) {
    return NextResponse.json({ error: "Name the GPU to stop" }, { status: 400 });
  }
  const result = await stopColabRuntime(body.endpoint);
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
