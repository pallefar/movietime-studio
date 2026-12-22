import path from "node:path";
import { NextResponse } from "next/server";
import { DATA_ROOT } from "@/lib/paths";
import { executeStudioTool, STUDIO_TOOLS_MCP } from "@/lib/studio-tools";

export const runtime = "nodejs";
export const maxDuration = 300;

const PROTOCOL_VERSION = "2024-11-05";
const WORKSPACE_ROOT = path.resolve(DATA_ROOT, "..");

export async function GET() {
  const stdioScript = path.join(WORKSPACE_ROOT, "scripts", "movietime_mcp_server.mjs");
  return NextResponse.json({
    ok: true,
    name: "movietime-studio",
    version: "1.0.0",
    protocolVersion: PROTOCOL_VERSION,
    httpEndpoint: "http://127.0.0.1:3100/api/mcp",
    stdioCommand: "node",
    stdioArgs: [stdioScript],
    toolsCount: STUDIO_TOOLS_MCP.length,
    tools: STUDIO_TOOLS_MCP,
    clientConfigs: {
      cherryStudioDeepSeek: {
        mcpServers: {
          "movietime-studio": {
            type: "streamableHttp",
            url: "http://127.0.0.1:3100/api/mcp",
          },
        },
      },
      claudeDesktopOrCursor: {
        mcpServers: {
          "movietime-studio": {
            command: "node",
            args: [stdioScript],
            env: { MOVIETIME_STUDIO_URL: "http://127.0.0.1:3100" },
          },
        },
      },
      codexCliToml: `[mcp_servers.movietime_studio]\ncommand = "node"\nargs = ["${stdioScript}"]\n\n[mcp_servers.movietime_studio.env]\nMOVIETIME_STUDIO_URL = "http://127.0.0.1:3100"`,
    },
  });
}

export async function POST(req: Request) {
  let reqId: string | number | null = null;
  try {
    const rpc = (await req.json()) as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };
    reqId = rpc.id ?? null;
    const method = String(rpc.method || "");
    const params = rpc.params || {};

    if (method === "initialize") {
      return NextResponse.json({
        jsonrpc: "2.0",
        id: reqId,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "movietime-studio", version: "1.0.0" },
        },
      });
    }

    if (method === "notifications/initialized" || method === "notifications/cancelled") {
      return NextResponse.json({ jsonrpc: "2.0", id: reqId, result: {} });
    }

    if (method === "ping") {
      return NextResponse.json({ jsonrpc: "2.0", id: reqId, result: {} });
    }

    if (method === "tools/list") {
      return NextResponse.json({
        jsonrpc: "2.0",
        id: reqId,
        result: { tools: STUDIO_TOOLS_MCP },
      });
    }

    if (method === "tools/call") {
      const toolName = String(params.name || "");
      const args =
        params.arguments && typeof params.arguments === "object"
          ? (params.arguments as Record<string, unknown>)
          : {};
      const projectId = String(args.projectId || "5c5af5a5-878c-466f-b648-4421502771f7");
      const ageVerified18Plus = args.ageVerified18Plus === true;

      const res = await executeStudioTool(toolName, args, { projectId, ageVerified18Plus });
      return NextResponse.json({
        jsonrpc: "2.0",
        id: reqId,
        result: {
          content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
          isError: !res.ok,
        },
      });
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: reqId,
        error: { code: -32601, message: `Method not found: ${method}` },
      },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: reqId,
        error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
      },
      { status: 500 }
    );
  }
}
