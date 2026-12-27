#!/usr/bin/env node
/**
 * Zero-dependency Model Context Protocol (MCP) Stdio Server wrapping OpenAI Codex CLI (`codex exec`, `codex review`, `codex debug models`).
 * Works with Codex CLI 0.177+ (which removed the legacy `codex mcp-server` subcommand) across macOS, Linux, and Windows.
 */
import { execFile } from "node:child_process";
import readline from "node:readline";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const TOOLS = [
  {
    name: "codex_exec",
    description: "Run OpenAI Codex CLI non-interactively in a directory with an optional model ID (e.g. for website design or code generation).",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "Detailed prompt/instructions for Codex." },
        model: { type: "string", description: "Optional Codex model ID (defaults to gpt-6.3-astra).", default: "gpt-6.3-astra" },
        effort: { type: "string", enum: ["low", "medium", "high", "xhigh", "max"], default: "medium", description: "Reasoning effort level." },
        cwd: { type: "string", description: "Working directory path (defaults to current directory)." },
        sandbox: { type: "string", enum: ["read-only", "workspace-write", "danger-full-access"], default: "workspace-write" },
      },
      required: ["prompt"],
    },
  },
  {
    name: "codex_models",
    description: "List all available models visible to the signed-in Codex account (`codex debug models`).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "codex_login_status",
    description: "Check whether Codex CLI is currently authenticated (`codex login status`).",
    inputSchema: { type: "object", properties: {} },
  },
];

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

async function handleToolCall(name, args = {}) {
  try {
    if (name === "codex_login_status") {
      const { stdout, stderr } = await execFileAsync("codex", ["login", "status"], { timeout: 15000 });
      return { content: [{ type: "text", text: (stdout || stderr || "OK").trim() }] };
    }
    if (name === "codex_models") {
      const { stdout, stderr } = await execFileAsync("codex", ["debug", "models"], { timeout: 20000, maxBuffer: 10 * 1024 * 1024 });
      return { content: [{ type: "text", text: (stdout || stderr || "{}").slice(0, 16000) }] };
    }
    if (name === "codex_exec") {
      const cliArgs = ["exec", "-m", String(args.model || "gpt-6.3-astra"), "-c", `model_reasoning_effort="${String(args.effort || "medium")}"`];
      if (args.sandbox) cliArgs.push("-s", String(args.sandbox));
      if (args.cwd) cliArgs.push("-C", String(args.cwd));
      cliArgs.push(String(args.prompt || ""));
      const { stdout, stderr } = await execFileAsync("codex", cliArgs, {
        cwd: args.cwd || process.cwd(),
        timeout: 300000,
        maxBuffer: 20 * 1024 * 1024,
      });
      return { content: [{ type: "text", text: (stdout || stderr || "Completed.").trim() }] };
    }
    return { isError: true, content: [{ type: "text", text: `Unknown tool: ${name}` }] };
  } catch (err) {
    return {
      isError: true,
      content: [{ type: "text", text: `Codex error: ${err?.stderr || err?.stdout || err?.message || String(err)}` }],
    };
  }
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
  const id = req.id;
  const method = req.method;
  if (method === "notifications/initialized") return;
  if (method === "initialize") {
    return send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: req.params?.protocolVersion || "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "codex-mcp-bridge", version: "1.0.0" },
      },
    });
  }
  if (method === "tools/list") {
    return send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
  }
  if (method === "tools/call") {
    const res = await handleToolCall(req.params?.name, req.params?.arguments || {});
    return send({ jsonrpc: "2.0", id, result: res });
  }
  if (id !== undefined) {
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
});
