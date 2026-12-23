import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const IS_WIN = process.platform === "win32";

/** Folders command-line tools are installed in that a server started from the Dock or a service may not have on PATH. */
function searchDirs(): string[] {
  const home = os.homedir();
  const extra = IS_WIN
    ? [path.join(home, ".local", "bin"), path.join(process.env.APPDATA || home, "npm")]
    : [path.join(home, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin", path.join(home, "bin")];
  return [...new Set([...(process.env.PATH || "").split(path.delimiter).filter(Boolean), ...extra])];
}

export function findTool(name: string, extraPaths: string[] = []): string | null {
  const names = IS_WIN ? [`${name}.exe`, `${name}.cmd`] : [name];
  const candidates = [...extraPaths, ...searchDirs().flatMap((d) => names.map((n) => path.join(d, n)))];
  for (const candidate of candidates) {
    try {
      if (!fs.statSync(candidate).isFile()) continue;
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // not here, or not executable
    }
  }
  return null;
}

export interface ToolResult {
  code: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

/** Runs a tool with no terminal attached, so one that wants a sign-in fails instead of waiting for input. */
export function runTool(bin: string, args: string[], timeoutMs: number, cwd?: string): Promise<ToolResult> {
  return new Promise((resolve) => {
    const child = execFile(
      bin,
      args,
      {
        cwd,
        timeout: timeoutMs,
        maxBuffer: 2 * 1024 * 1024,
        // npm installs .cmd shims on Windows, which only start through a shell.
        shell: IS_WIN && /\.(cmd|bat)$/i.test(bin),
        env: { ...process.env, PATH: searchDirs().join(path.delimiter), NO_COLOR: "1" },
      },
      (err, stdout, stderr) => {
        resolve({
          code: err ? (typeof err.code === "number" ? err.code : 1) : 0,
          stdout: String(stdout),
          stderr: String(stderr || (err && !stdout ? err.message : "")),
          timedOut: Boolean(err?.killed),
        });
      }
    );
    child.stdin?.end();
  });
}

/** A page on another site must not be able to start or stop work on this machine. */
export function isCrossSite(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  return Boolean(site && site !== "same-origin" && site !== "none");
}
