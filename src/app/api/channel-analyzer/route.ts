import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { analyzeYoutubeChannel } from "../../../../studio-cloud/src/channel_analyzer";

const CLOUD_URL = (process.env.STUDIO_CLOUD_URL || "https://studio.chroniclesofarda.com").replace(/\/+$/, "");

function resolveWorkerToken(): string {
  const envTok = (process.env.WORKER_API_TOKEN || "").trim();
  if (envTok) return envTok;
  try {
    const envPath = path.join(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
        if (line.trim().startsWith("WORKER_API_TOKEN=")) {
          return line.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
        }
      }
    }
  } catch {}
  return "";
}

export async function GET() {
  const tok = resolveWorkerToken();
  if (!tok) {
    return NextResponse.json({ ok: true, analyses: [], source: "local_no_cloud_token" });
  }
  try {
    const res = await fetch(`${CLOUD_URL}/api/channel-analyzer/history`, {
      headers: { Authorization: `Bearer ${tok}` },
      cache: "no-store",
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    return NextResponse.json({
      ok: true,
      analyses: [],
      warning: err instanceof Error ? err.message : "Could not load Cloud Studio analysis history",
    });
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const tok = resolveWorkerToken();

  // Action 1: Create new Channel / Brand Workspace directly from modeled style blueprint
  if (body.action === "create_brand") {
    if (!tok) {
      return NextResponse.json({ ok: false, error: "WORKER_API_TOKEN not configured for Cloud Studio brand creation." }, { status: 400 });
    }
    try {
      const res = await fetch(`${CLOUD_URL}/api/brands`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tok}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body.brand || {}),
      });
      const data = await res.json();
      return NextResponse.json(data, { status: res.status });
    } catch (err) {
      return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "Brand creation failed" }, { status: 500 });
    }
  }

  // Action 2: Analyze YouTube Channel & Model Style (Cloud Studio primary -> local Node fallback!)
  const channelUrl = String(body.channelUrl || body.url || "").trim();
  const targetChannelName = String(body.targetChannelName || "").trim();
  const targetTopic = String(body.targetTopic || "").trim();
  if (!channelUrl) {
    return NextResponse.json({ ok: false, error: "channelUrl or @handle is required." }, { status: 400 });
  }

  if (tok) {
    try {
      const res = await fetch(`${CLOUD_URL}/api/channel-analyzer/analyze`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tok}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ channelUrl, targetChannelName, targetTopic }),
      });
      if (res.ok) {
        const data = await res.json();
        return NextResponse.json(data);
      }
    } catch {}
  }

  // Local fallback (zero cloud dependency)
  try {
    const result = await analyzeYoutubeChannel(channelUrl, { targetChannelName, targetTopic });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Channel analysis failed" },
      { status: 400 }
    );
  }
}
