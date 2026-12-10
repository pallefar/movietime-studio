import { NextResponse } from "next/server";
import { getSettings, saveSettings } from "@/lib/db";
import { discoverMcpTools } from "@/lib/providers/mcp-client";
import type { McpServerConfig, StudioSettings } from "@/lib/types";

export async function GET() {
  return NextResponse.json({ settings: await getSettings() });
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as { settings: StudioSettings };
    const saved = await saveSettings(body.settings);
    return NextResponse.json({ settings: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "discover_mcp";
      server: McpServerConfig;
    };
    if (body.action === "discover_mcp") {
      const tools = await discoverMcpTools(body.server);
      return NextResponse.json({ tools });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to connect to MCP server",
      },
      { status: 500 }
    );
  }
}
