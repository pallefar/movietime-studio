import { NextResponse } from "next/server";
import { isCrossSite } from "@/lib/local-tools";
import { getStudioStatus, testAssistant } from "@/lib/studio-status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  return NextResponse.json(await getStudioStatus(fresh));
}

export async function POST(req: Request) {
  if (isCrossSite(req)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { test?: string };
  const result = await testAssistant(body.test || "");
  return result
    ? NextResponse.json(result)
    : NextResponse.json({ error: "This assistant can't be tested from here" }, { status: 400 });
}
