import { NextResponse } from "next/server";
import { getSettings, saveSettings } from "@/lib/db";
import { discoverMcpTools } from "@/lib/providers/mcp-client";
import { fetchVivixStatus } from "@/lib/providers/vivix-provider";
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
      action: "discover_mcp" | "test_vivix";
      server?: McpServerConfig;
      apiKey?: string;
      baseUrl?: string;
    };
    if (body.action === "discover_mcp" && body.server) {
      const tools = await discoverMcpTools(body.server);
      return NextResponse.json({ tools });
    }
    if (body.action === "test_vivix") {
      const current = await getSettings();
      const apiKey =
        body.apiKey?.trim() ||
        current.vivix?.apiKey?.trim() ||
        process.env.VIVIX_API_KEY?.trim() ||
        "";
      if (!apiKey) {
        return NextResponse.json(
          { error: "Enter a Vivix API key first (or set VIVIX_API_KEY in .env)." },
          { status: 400 }
        );
      }
      const baseUrl =
        body.baseUrl?.trim() || current.vivix?.baseUrl?.trim() || "https://api.vivix.ai";
      const status = await fetchVivixStatus(apiKey, baseUrl);
      return NextResponse.json(status);
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Provider request failed",
      },
      { status: 500 }
    );
  }
}
