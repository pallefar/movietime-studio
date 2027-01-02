import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findTool } from "./local-tools";

/**
 * Runs Claude Code as an agent that follows a style pack. Packs are other people's work, so the agent is fenced in: its
 * commands run in Claude Code's sandbox, can write only to the video's own folder, can reach only the hosts below, and never
 * see the studio's keys. Without a working sandbox it does not start.
 */
const HOSTS = ["speech.platform.bing.com", "registry.npmjs.org", "pypi.org", "files.pythonhosted.org"];
const SECRET = /key|token|secret|passw|credential|database_url|^pg/i;

/** Python tools that the stickman pack prepares for itself, outside the video's folder. */
const TOOL_CACHE = path.join(os.homedir(), ".local", "share", "directing-stickman-videos");

export const agentSettings = (packDir: string) => ({
  permissions: { blockReadsOutsideWorkingDirectories: true, deny: ["WebFetch", `Edit(/${packDir}/**)`] },
  sandbox: {
    enabled: true,
    failIfUnavailable: true,
    autoAllowBashIfSandboxed: true,
    allowUnsandboxedCommands: false,
    filesystem: { allowWrite: [TOOL_CACHE], denyWrite: [packDir] },
    network: {
      allowedDomains: HOSTS,
      strictAllowlist: true,
      allowLocalBinding: true,
      // Lets the headless browser that draws the pictures start on a Mac.
      allowMachLookup: ["org.chromium.*", "com.google.Chrome.*", "com.google.chrome.for.testing.*"],
    },
  },
});

/** The environment without anything that looks like a key. Claude keeps its own sign-in. */
export const agentEnv = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv =>
  Object.fromEntries(Object.entries(env).filter(([k]) => /^(ANTHROPIC|CLAUDE)_/.test(k) || !SECRET.test(k))) as NodeJS.ProcessEnv;

const CHROMES = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"];

export interface AgentRun {
  prompt: string;
  cwd: string;
  packDir: string;
  session: string;
  resume: boolean;
  minutes: number;
  onStep: (text: string) => void;
  onStart: (child: ChildProcess) => void;
}

interface StreamLine {
  type?: string;
  is_error?: boolean;
  result?: string;
  message?: { content?: Array<{ type?: string; text?: string; input?: { description?: string } }> };
}

export function runAgent(run: AgentRun): Promise<void> {
  const bin = findTool("claude");
  if (!bin) return Promise.reject(new Error("The Claude command-line tool is not installed on this computer"));
  if (process.platform === "win32") return Promise.reject(new Error("This works on a Mac or Linux, because Claude's sandbox doesn't run on Windows"));
  fs.mkdirSync(TOOL_CACHE, { recursive: true });
  const args = [
    "-p", run.prompt,
    run.resume ? "--resume" : "--session-id", run.session,
    "--output-format", "stream-json", "--verbose",
    "--permission-mode", "acceptEdits",
    "--setting-sources", "",
    "--strict-mcp-config",
    "--settings", JSON.stringify(agentSettings(run.packDir)),
    "--add-dir", run.packDir,
    "--tools", "Bash,Read,Write,Edit,Glob,Grep,WebSearch",
    "--allowedTools", "WebSearch",
  ];
  return new Promise((resolve, reject) => {
    const chrome = process.env.CHROME_PATH || CHROMES.find((f) => fs.existsSync(f));
    const child = spawn(bin, args, {
      cwd: run.cwd,
      env: { ...agentEnv(process.env), ...(chrome ? { CHROME_PATH: chrome } : {}), NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    });
    run.onStart(child);
    let rest = "";
    let errors = "";
    let result: StreamLine | null = null;
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      stopAgent(child);
    }, run.minutes * 60_000);
    child.stdout.setEncoding("utf-8");
    child.stdout.on("data", (chunk: string) => {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop() ?? "";
      for (const line of lines) {
        let data: StreamLine;
        try {
          data = JSON.parse(line) as StreamLine;
        } catch {
          continue;
        }
        if (data.type === "result") result = data;
        const step = data.type === "assistant" && data.message?.content?.map((c) => c.input?.description || (c.type === "text" ? c.text : "")).filter(Boolean).at(-1);
        if (step) run.onStep(step.replace(/\s+/g, " ").slice(0, 200));
      }
    });
    child.stderr.on("data", (chunk: Buffer) => void (errors = (errors + chunk).slice(-2000)));
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (late) reject(new Error(`Claude was still working after ${run.minutes} minutes, so it was stopped`));
      else if (code !== 0 || !result || result.is_error) reject(new Error((result?.result || errors).trim().slice(-400) || "Claude ended without a result"));
      else resolve();
    });
  });
}

/** Stops the agent together with everything it started. */
export function stopAgent(child: ChildProcess): void {
  if (!child.pid || child.exitCode !== null) return;
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
}
