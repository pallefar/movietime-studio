import fs from "node:fs";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { McpServerConfig, McpToolInfo } from "../types";

async function connectMcpClient(server: McpServerConfig): Promise<Client> {
  const client = new Client(
    { name: "movietime-studio", version: "0.1.0" },
    { capabilities: {} }
  );

  if (server.transport === "stdio") {
    if (!server.command) {
      throw new Error(`MCP server "${server.name}" is missing a stdio command.`);
    }
    const transport = new StdioClientTransport({
      command: server.command,
      args: server.args || [],
      env: { ...process.env, ...(server.env || {}) } as Record<string, string>,
    });
    await client.connect(transport);
    return client;
  }

  if (!server.url) {
    throw new Error(`MCP server "${server.name}" is missing an HTTP URL.`);
  }
  const transport = new StreamableHTTPClientTransport(new URL(server.url), {
    requestInit: server.headers ? { headers: server.headers } : undefined,
  });
  await client.connect(transport);
  return client;
}

export async function discoverMcpTools(
  server: McpServerConfig
): Promise<McpToolInfo[]> {
  const client = await connectMcpClient(server);
  try {
    const res = await client.listTools();
    return (res.tools || []).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema as Record<string, unknown> | undefined,
    }));
  } finally {
    await client.close().catch(() => {});
  }
}

export async function invokeMcpTool(
  server: McpServerConfig,
  toolName: string,
  args: Record<string, unknown>
): Promise<{
  text?: string;
  binaryBase64?: string;
  mimeType?: string;
  filePath?: string;
  raw: unknown;
}> {
  const client = await connectMcpClient(server);
  try {
    const result = await client.callTool({
      name: toolName,
      arguments: args,
    });

    const content = (result.content || []) as Array<Record<string, unknown>>;
    let textParts: string[] = [];
    let binaryBase64: string | undefined;
    let mimeType: string | undefined;
    let filePath: string | undefined;

    for (const item of content) {
      if (item.type === "text" && typeof item.text === "string") {
        textParts.push(item.text);
        try {
          const parsed = JSON.parse(item.text) as Record<string, unknown>;
          if (typeof parsed.filePath === "string") filePath = parsed.filePath;
          if (typeof parsed.path === "string") filePath = parsed.path;
          if (typeof parsed.base64 === "string") binaryBase64 = parsed.base64;
        } catch {
          // Plain text response
        }
      } else if (
        (item.type === "image" || item.type === "audio") &&
        typeof item.data === "string"
      ) {
        binaryBase64 = item.data;
        mimeType = typeof item.mimeType === "string" ? item.mimeType : undefined;
      }
    }

    return {
      text: textParts.join("\n").trim() || undefined,
      binaryBase64,
      mimeType,
      filePath,
      raw: result,
    };
  } finally {
    await client.close().catch(() => {});
  }
}

export async function materializeMcpMediaOutput(
  result: Awaited<ReturnType<typeof invokeMcpTool>>,
  outputAbsPath: string
): Promise<string> {
  fs.mkdirSync(path.dirname(outputAbsPath), { recursive: true });
  if (result.binaryBase64) {
    fs.writeFileSync(outputAbsPath, Buffer.from(result.binaryBase64, "base64"));
    return outputAbsPath;
  }
  if (result.filePath && fs.existsSync(result.filePath)) {
    fs.copyFileSync(result.filePath, outputAbsPath);
    return outputAbsPath;
  }
  if (result.text && /^https?:\/\//i.test(result.text.trim())) {
    const resp = await fetch(result.text.trim());
    if (!resp.ok) throw new Error(`Failed to fetch MCP media URL: ${resp.status}`);
    const arr = await resp.arrayBuffer();
    fs.writeFileSync(outputAbsPath, Buffer.from(arr));
    return outputAbsPath;
  }
  throw new Error(
    "MCP tool returned no recognizable media payload (expected base64 image/audio, local filePath, or URL)."
  );
}
