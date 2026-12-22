#!/usr/bin/env node
/**
 * MovieTime Studio Model Context Protocol (MCP) Stdio Server.
 * Speaks standard newline-delimited JSON-RPC 2.0 over stdin/stdout so Antigravity,
 * OpenAI Codex, Claude Desktop, Cursor, or Cherry Studio (DeepSeek) can drive
 * the entire MovieTime Studio platform (LoRAs, Civitai, DeepSeek prompts, MLX/RTX renders).
 */
import readline from "node:readline";

const STUDIO_URL = (process.env.MOVIETIME_STUDIO_URL || "http://127.0.0.1:3100").replace(/\/+$/, "");

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const hasId = req && Object.prototype.hasOwnProperty.call(req, "id") && req.id !== undefined && req.id !== null;
  try {
    const res = await fetch(`${STUDIO_URL}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    });
    const data = await res.json();
    if (hasId) {
      send(data);
    }
  } catch (err) {
    if (hasId) {
      send({
        jsonrpc: "2.0",
        id: req.id,
        error: {
          code: -32603,
          message: `MovieTime Studio MCP bridge failed connecting to ${STUDIO_URL}/api/mcp: ${
            err instanceof Error ? err.message : String(err)
          }`,
        },
      });
    }
  }
});
