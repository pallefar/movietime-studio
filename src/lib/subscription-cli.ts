import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findTool, runTool } from "./local-tools";

/** Asks the Claude or Antigravity CLI, which use the signed-in plan instead of an API key. */
export async function askSubscriptionCli(
  provider: "claude_cli" | "gemini_cli",
  prompt: string,
  opts: { model?: string; images?: string[]; timeoutMs?: number } = {}
): Promise<string> {
  const isClaude = provider === "claude_cli";
  const name = isClaude ? "Claude" : "Antigravity";
  const images = opts.images ?? [];
  const bin = findTool(isClaude ? "claude" : "agy");
  if (!bin) throw new Error(`The ${name} CLI is not installed on this computer. See the Control Room for how to set it up.`);
  if (images.length > 0 && !isClaude) throw new Error("Video checks here work with Claude or Codex. Switch the provider and send again.");

  // The assistant works in a folder that holds only the pictures it should look at.
  const cwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "studio-ask-")));
  try {
    let text = prompt;
    if (images.length > 0) {
      const copies = images.map((from, i) => {
        const to = path.join(cwd, `picture-${String(i + 1).padStart(2, "0")}${path.extname(from)}`);
        fs.copyFileSync(from, to);
        return to;
      });
      text += `\n\nThe attached pictures, in order, are these files. Read every one before you answer:\n${copies.join("\n")}`;
    }
    const args = isClaude
      ? ["-p", text, "--no-session-persistence", "--tools", images.length > 0 ? "Read" : ""]
      : ["-p", text, "--print-timeout", "150s"];
    if (opts.model) args.push("--model", opts.model);
    const r = await runTool(bin, args, opts.timeoutMs ?? 160_000, cwd);
    if (r.timedOut) throw new Error(`${name} did not answer in time.`);
    if (r.code !== 0 || !r.stdout.trim()) {
      throw new Error((r.stderr || r.stdout).trim().slice(-400) || `${name} ended without an answer.`);
    }
    return r.stdout.trim();
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}
